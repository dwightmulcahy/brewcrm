migrate(app=>{
  app.save(new Collection({
    name:"opportunity_events",type:"base",
    fields:[
      ...["account","cycle","action","actor","owner"].map(name=>({name,type:"text",max:80})),
      {name:"sequence",type:"number"},{name:"until_ms",type:"number"},
      {name:"created",type:"autodate",onCreate:true}
    ],
    indexes:["CREATE UNIQUE INDEX idx_opportunity_step ON opportunity_events (account,cycle,sequence)"]
  }));
},app=>{
  if (app.countRecords("opportunity_events")) throw new Error("Preserve opportunity events before rollback");
  app.delete(app.findCollectionByNameOrId("opportunity_events"));
});
