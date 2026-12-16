// Public offline shell. No SDK, session, account directory or network calls.
const form = document.querySelector("#capture");
const statusLine = document.querySelector("#result");
const hex = bytes => Array.from(new Uint8Array(bytes),b=>b.toString(16).padStart(2,"0")).join("");
const bytes = value => Uint8Array.from(value.match(/../g),part=>parseInt(part,16));
const encoder = new TextEncoder();
form.onsubmit = async event => {
  event.preventDefault();
  const fields = form.elements;
  const [user,account] = fields.code.value.split(".");
  const name = "brewcrm.offline-vault." + user;
  const passphrase = fields.secret.value;
  fields.secret.value = "";
  const summary = fields.note.value.trim();
  fields.save.disabled = fields.note.readOnly = fields.code.readOnly = true;
  statusLine.textContent = "Saving… / Guardando…";
  try {
    const raw = localStorage.getItem(name);
    const vault = JSON.parse(raw);
    if (!summary || vault?.version !== 1 || !/^[a-f0-9]{32}$/.test(vault.salt) ||
        !/^[a-f0-9]{24}$/.test(vault.iv) || !/^(?:[a-f0-9]{2})+$/.test(vault.payload)) throw Error();
    const material = await crypto.subtle.importKey("raw",encoder.encode(passphrase),"PBKDF2",false,["deriveKey"]);
    const key = await crypto.subtle.deriveKey({name:"PBKDF2",hash:"SHA-256",salt:bytes(vault.salt),iterations:600000},
      material,{name:"AES-GCM",length:256},false,["decrypt","encrypt"]);
    const additionalData = encoder.encode(user);
    const plain = await crypto.subtle.decrypt({name:"AES-GCM",iv:bytes(vault.iv),additionalData},key,bytes(vault.payload));
    const rows = JSON.parse(new TextDecoder().decode(plain));
    if (!Array.isArray(rows) || rows.length>=50 || rows.some(row=>row.user!==user)) throw Error();
    rows.push({user,body:{account,summary,key:crypto.randomUUID(),occurred_at:new Date().toISOString()}});
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const payload = await crypto.subtle.encrypt({name:"AES-GCM",iv,additionalData},key,encoder.encode(JSON.stringify(rows)));
    await navigator.locks.request(name,()=>{
      if (localStorage.getItem(name)!==raw) throw Error();
      localStorage.setItem(name,JSON.stringify({version:1,salt:vault.salt,iv:hex(iv),payload:hex(payload)}));
    });
    form.reset();
    statusLine.textContent = "Encrypted on device. Sign in online and unlock Offline visits to sync. / Cifrado. Inicia sesión y desbloquea las visitas para sincronizar.";
  } catch {
    statusLine.textContent = "Not saved. Check code, passphrase and vault space, then retry. / No guardado. Verifica el código, la frase y el espacio.";
  } finally {
    fields.save.disabled = fields.note.readOnly = fields.code.readOnly = false;
  }
};
window.addEventListener("pagehide",()=>form.reset());
