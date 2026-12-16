"""Run the BrewCRM Playwright contract against an isolated real BrewForecast."""
import os
import socket
import subprocess
import tempfile
import threading
import time
from pathlib import Path

import uvicorn
from brewforecast.api import create_app
from brewforecast.db import initialize, connection


def run():
    os.environ["BREWFORECAST_WHOLESALE_TOKEN"] = "fixture-only-forecast-test-0000000001"
    with tempfile.TemporaryDirectory() as folder, socket.socket() as sock:
        db = Path(folder) / "fixture.sqlite"
        initialize(db)
        with connection(db) as conn:
            conn.execute("INSERT INTO beers(name,keg_ml,loss_bps,lead_days,safety_days) VALUES('Test IPA',19560,0,7,2)")
            conn.execute("INSERT INTO product_mappings(variant_id,beer_id,serving_ml,channel) VALUES('fixture-keg',1,19560,'distribution')")
            conn.execute("""INSERT INTO stock_events(event_key,beer_id,stock_type,occurred_at,kind,volume_ml,note,recorded_at)
                VALUES('test',1,'draft','2026-01-01T00:00:00Z','count',78240,'test','2026-01-01T00:00:00Z')""")
        sock.bind(("127.0.0.1", 0))
        app = create_app(db, credentials=("fixture", "fixture-only-password"))
        server = uvicorn.Server(uvicorn.Config(app, log_level="warning"))
        thread = threading.Thread(target=server.run, kwargs={"sockets": [sock]}, daemon=True)
        thread.start()
        try:
            for _ in range(300):
                if server.started:
                    break
                time.sleep(0.05)
            assert server.started
            env = dict(os.environ, E2E_FORECAST_URL=f"http://127.0.0.1:{sock.getsockname()[1]}")
            subprocess.run(["node_modules/.bin/playwright", "test", "-c", "playwright.e2e.config.mjs",
                            "22-forecast", "--timeout=120000"], env=env, check=True)
            with connection(db) as conn:
                assert conn.execute("SELECT count(*),sum(volume_ml) FROM stock_events").fetchone()[:] == (1, 78240)
        finally:
            server.should_exit = True
            thread.join(10)


if __name__ == "__main__":
    run()
