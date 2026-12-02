import { execFileSync } from "node:child_process";
import { mkdtempSync, writeFileSync, rmSync } from "node:fs";
import { join, resolve } from "node:path";
import { tmpdir } from "node:os";
import { createRequire } from "node:module";
let temp;
export function loadSimulatorModules(){
 if(temp)return temp;
 const root=resolve(import.meta.dirname,"..");
 temp=mkdtempSync(join(tmpdir(),"wms-sim-tests-"));
 const files=["lib/wms.ts","lib/simulation-types.ts","lib/simulation-common.ts","lib/simulation-runner.ts","lib/capacity-simulation.ts","lib/order-volume-simulation.ts","lib/inventory-expiry-simulation.ts","lib/shipping-capacity-simulation.ts","lib/layout-scenario.ts","lib/layout-decision-reasoner.ts"].map(x=>join(root,x));
 execFileSync(process.execPath,[join(root,"node_modules/typescript/bin/tsc"),"--target","ES2022","--module","commonjs","--moduleResolution","node","--skipLibCheck","--lib","ES2022,DOM","--outDir",temp,...files],{stdio:"inherit"});
 writeFileSync(join(temp,"package.json"),'{"type":"commonjs"}');
 const req=createRequire(import.meta.url), inside=createRequire(join(temp,"tests.cjs"));
 return {runner:inside(join(temp,"simulation-runner.js")),capacity:inside(join(temp,"capacity-simulation.js")),order:inside(join(temp,"order-volume-simulation.js")),inventory:inside(join(temp,"inventory-expiry-simulation.js")),shipping:inside(join(temp,"shipping-capacity-simulation.js")),layout:inside(join(temp,"layout-scenario.js")),reasoner:inside(join(temp,"layout-decision-reasoner.js")),common:inside(join(temp,"simulation-common.js")),cleanup(){rmSync(temp,{recursive:true,force:true});temp=null;}};
}
