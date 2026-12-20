import { randomUUID } from "node:crypto";
import { closeSync, existsSync, fsyncSync, lstatSync, mkdirSync, mkdtempSync, openSync, readFileSync, readdirSync, renameSync, rmdirSync, rmSync, statSync, writeFileSync } from "node:fs";
import { dirname, join, relative, sep } from "node:path";
import { isDeepStrictEqual } from "node:util";
import { PROJECT_FORMAT, type ImportLost, type ProjectDetail, type ProjectSnapshot, type ProjectSummary, type NamedVersion, type SceneLocation, type WorkspaceSummary, type WorkspaceTree } from "../shared/project.ts";
import type { RoomCatalog } from "../shared/room.ts";
import { cleared, follow, followed } from "./scene-today.ts";
import { draftView, newRoom, parseRoom, recordOf, restoredRecord, RoomError, sceneView, storedRecord, validateAsset, validatePeople, type RoomRecord, type RoomTemplate } from "./room-model.ts";
import { catalogBuilds, type Builds } from "../shared/scene-view.ts";
import { viewScene } from "../shared/scene-reader.ts";
import { difference } from "../shared/components/src/play.ts";
import type { Thing } from "../shared/components/src/scene.ts";
import type { Written } from "../shared/scene-reader.ts";
import { isId } from "./names.ts";
import { LIMITS } from "./limits.ts";
import { id, inspectPackage, invalid, makePackage, markdown, name, object, ProjectError, resolvePackage } from "./project-package.ts";

/** A scene's file: its record, whose scene of parts names the editions it uses, read with the library of today. */
export interface StoredScene { portableId: string; sourceRevision: number; record: RoomRecord }
/** What an address /workspaces/{id} of a workspace, project or scene resolves to (see ProjectStore.link). */
export interface LinkTarget { kind:"workspace"|"project"|"scene"; id:string; name:string; path:string; opens:{scene:{id:string;name:string};project:{id:string;name:string};workspace:{id:string;name:string}} }
interface Location extends ProjectSummary { copiedFrom?:string; dir: string; device: number; inode: number; workspaces: string[] }
/** Projects written before workspaces existed belong to this one. */
/** The store's folder under <data>, named for what it holds: scenes in the one form of every program (shared/scene-reader.ts),
 *  read with the library of today. A store whose files change their kind gets a new name: scene-4, made at the first start
 *  from scene-3 (server/convert-store.ts). A literal, never computed. */
export const STORE = "scene-4";
export const DEFAULT_WORKSPACE = "00000000-0000-4000-8000-000000000001";
/** Demo scenes live here, one per browser, reset to the furnished default each time they are opened. Never listed. */
export const DEMO_WORKSPACE = "00000000-0000-4000-8000-000000000002";
const DEMO = {id:DEMO_WORKSPACE,name:"Demo"};
/** What an open public sandbox may do: navigate and create, nothing that reads or writes files outside the store. */
const PUBLIC_COMMANDS = new Set(["demo.open","workspace.create","workspace.rename","project.list","link.for","project.open","project.create","project.rename","project.scene","scene.rename"]);
const byName = (a:{name:string},b:{name:string}) => a.name.localeCompare(b.name,"en",{numeric:true});
/** "My project" when there is none yet, then the count plus one ("Project 3" beside two others), skipping names in use. */
function nextName(first:string, stem:string, used:string[]) {
  if (!used.length) return first;
  for (let i=used.length+1;;i++) if (!used.includes(stem+" "+i)) return stem+" "+i;
}
function sameFolder(p:Location) {
  const stat=lstatSync(p.dir,{throwIfNoEntry:false});
  return stat?.isDirectory() && stat.dev===p.device && stat.ino===p.inode;
}
const reserved = new Set(["project.json","project.md","scenes","versions","dependencies","assessment.json","workspaces.json"]);
const mkdir = (dir:string) => mkdirSync(dir,{mode:0o700});
/** What the store could not read and went on without: the kinds counted in /api/health. */
type Kind = "projects"|"scenes"|"workspaces";
/** Asked before anything is created: the public limits of whoever asks; false refuses. Passed down to the store, because
 *  every door ends here: one visitor made 40 of 40 workspaces through the MCP address, where the limit was read from the
 *  JSON-RPC message's own `id` and never found a command's name (data review S4, 2026-12-02). */
export type Allow = () => boolean;
function load(file:string) {
  if (!lstatSync(file).isFile()) throw invalid("Expected a regular file at " + file);
  return readFileSync(file,"utf8");
}
function atom(file:string, content:string) {
  const tmp = join(dirname(file),".write-" + randomUUID());
  const fd = openSync(tmp,"wx",0o600);
  try {
    try { writeFileSync(fd,content); fsyncSync(fd); } finally { closeSync(fd); }
    renameSync(tmp,file);
  } finally { rmSync(tmp,{force:true}); }
}
const write = (file:string,v:unknown) => atom(file,JSON.stringify(v));
function safeFolder(raw: unknown) {
  if (typeof raw!=="string" || raw.length>800 || raw.split("/").length>24 || raw.split("/").some(p=>
    !p || p!==p.trim() || p.startsWith(".") || p.length>120 || /[<>:"\\|?*\p{C}]/u.test(p) || reserved.has(p.toLowerCase()))) throw invalid("Choose visible folder names inside the projects directory, for example Client/Study.");
  return raw;
}
const folderLabel = (n:string) => n.replace(/[<>:"\\/|?*\p{C}]/gu,"-").replace(/^\.+/,"").trim() || "Project";
const fileIds = (dir:string) => {
  if (!lstatSync(dir).isDirectory()) throw invalid("Expected a project data directory.");
  return readdirSync(dir,{withFileTypes:true}).filter(f=>f.isFile() && f.name.endsWith(".json") && isId(f.name.slice(0,-5))).map(f=>f.name.slice(0,-5)).sort();
};
/** A scene file's text around the record's own (storedRecord). */
const storedText = ({portableId,sourceRevision}:Omit<StoredScene,"record">, record:string) => JSON.stringify({portableId,sourceRevision}).slice(0,-1)+",\"record\":"+record+"}";
/** The text of a scene file: its record as stored (storedRecord), under its portable id at its source revision. */
export const sceneFile = (head:Omit<StoredScene,"record">, record:RoomRecord, text=storedRecord(record).text) => storedText(head,text);
/** The text of a named version's file: its id, its name and the scene as a scene file holds it (shared/scene-reader.ts Written). */
export const versionFile = (v:{id:string;name:string}, {arranged,told}:Written) => JSON.stringify({id:v.id,name:v.name,arranged,told});
/** A stored scene as a package, a named version and compare take it: under its portable id, at its source revision. */
const portable = ({record:{arranged,told},portableId,sourceRevision}:StoredScene):Written => ({arranged:{...arranged,id:portableId},told:{...told,version:sourceRevision}});
/** A scene as it is stored, without a record's history. */
const formOf = ({arranged,told}:Written):Written => ({arranged,told});
const notInDemo = () => new ProjectError("not_here","The demo workspace holds only each browser's own demo scene.","Make a workspace with workspace.create and work there.",403);
const missing = (what:string) => new ProjectError("not_found","Unknown " + what + ".","Open the project and choose one of its current IDs.",404);
const conflict = (message:string,hint:string) => new ProjectError("conflict",message,hint,409);
const safeRevision = (value:unknown) => Number.isSafeInteger(value) && Number(value)>=0;
const snapshotOrder = (p:ProjectSnapshot) => ({...p,scenes:[...p.scenes].sort((a,b)=>a.arranged.id.localeCompare(b.arranged.id)),versions:[...p.versions].sort((a,b)=>a.id.localeCompare(b.id))});

export class ProjectStore {
  private root:string;
  private index = new Map<string,Location>();
  private owners = new Map<string,Location>();
  private problems = new Map<string,Kind>();
  /** When this release began here: an undo history that a new release ends, ends then. */
  private since = new Date().toISOString();
  private logged = new Set<string>();   // each problem is written to the log once, not on every look
  constructor(private dataDir:string, private catalog:RoomCatalog, private publish:(record:RoomRecord)=>void, private publicMode=false,
    /** what demo.open makes: the demo (a control room), or the small room on a server of a check written for it */
    private demoTemplate:"demo"|"small"="demo") {
    this.root=join(dataDir,"projects");
    if (!existsSync(this.root)) mkdir(this.root);
    this.refresh();
  }
  /** One damaged or newer file never stops the rest (data review S6: one empty project.json, or one flipped byte, and the
   *  server did not start). It stays as it is on disk, is left out, and is counted in /api/health. */
  private skip(kind:Kind,what:string,e:unknown) { this.problems.set(kind+" "+what,kind); this.note(kind,what,e); }
  private note(kind:string,what:string,e:unknown) {
    const key=kind+" "+what, why=(e instanceof Error?e.message:String(e)).slice(0,300);
    if(this.logged.has(key+why) || this.logged.size>=1000) return;
    this.logged.add(key+why); console.error(JSON.stringify({skipped:kind,what,why}));
  }
  /** Counts only: no name and no ID leaves the server this way. On the public site not even counts (how much the site is used
   *  is nobody's business): any count of scenes, even of those that could not be read or would lose something, can be as
   *  large as the store (a lost build, a release store that fails), so there each says only yes or no. What a
   *  release check needs is that each is no (tools/deploy.ts storedData takes false as 0). A local server gives the numbers. */
  health() {
    const skipped=this.skippedCounts(), c=this.checked;
    const say=(n:number)=>this.publicMode?n>0:n;
    const selfCheck=c&&{...(this.publicMode?{}:{scenes:c.scenes,versions:c.versions}),unreadable:say(c.scenes+c.versions-c.readable),loses:say(c.loses),done:c.done};
    const told=Object.fromEntries(Object.entries(skipped).map(([k,n])=>[k,say(n)])) as Record<Kind,number|boolean>;
    return {...(this.publicMode?{}:{projects:this.index.size,scenes:this.sceneCount()}),skipped:told,...(selfCheck?{selfCheck}:{})};
  }
  private checked?:{scenes:number;versions:number;readable:number;loses:number;done:boolean};
  /** How many files of each kind could not be read, also where the public health says yes or no. */
  private skippedCounts() { const skipped:Record<Kind,number>={projects:0,scenes:0,workspaces:0}; for(const kind of this.problems.values()) skipped[kind]++; return skipped; }
  /** Opens every stored scene and named version once, one at a time with a pause between, so that /api/health can say how many
   *  this release reads before anyone asks for them. Changes nothing. A check started later ends this one. */
  async selfCheck(pauseMs:number,stopped:()=>boolean) {
    const found:NonNullable<typeof this.checked>={scenes:0,versions:0,readable:0,loses:0,done:false};
    this.checked=found; this.registry();
    const pause=()=>new Promise<void>(go=>setTimeout(go,pauseMs).unref?.()), over=()=>stopped() || this.checked!==found;
    // the scene as its file has it: the one read follows the library already, so only the file says what that takes
    const look=(what:string,w:Written)=>{ found.readable++; if(this.loses(what,w)) found.loses++; };
    for(const [ws,p] of [...this.owners]) {
      await pause();
      if(over()) return;
      if(this.owners.get(ws)!==p) continue;
      const stored=this.readable(p,ws); found.scenes++;
      if(stored) look(ws,this.stored(p,ws).record);
    }
    for(const p of [...this.index.values()]) for(const v of existsSync(join(p.dir,"versions"))?fileIds(join(p.dir,"versions")):[]) {
      await pause();
      if(over()) return;
      found.versions++;
      try {
        const raw=JSON.parse(load(join(p.dir,"versions",v+".json"))), record=this.versionRecord(raw);
        look(v,record);
      } catch { /* counted as unreadable */ }
    }
    found.done=true;
  }
  /** Whether the library of this release takes something from a scene, or leaves it breaking a rule of the room (followed says
   *  what; the log has it). Asked at the start, before anything is written, so a deploy that reads yes goes back and every
   *  scene is as it was (owner, 2026-12-16: dropped and said, but never unseen). */
  private loses(what:string, w:Written):boolean {
    let why:Error;
    try {
      const {written:now,lost}=followed(w,this.catalog);
      if(lost.length) why=new Error(lost.join("; "));
      else { const f=draftView(now,this.catalog); for(const i of f.assets) validateAsset(f,this.catalog,i); validatePeople(f,this.catalog); return false; }
    } catch(e) { if(!(e instanceof RoomError)) throw e; why=e; }
    this.note("builds",what,why); return true;
  }
  private refresh() {
    const projects=new Map<string,Location>(), owners=new Map<string,Location>();
    for(const [key,kind] of this.problems) if(kind==="projects") this.problems.delete(key);
    const walk=(dir:string) => {
      let stat, files;
      try {
        stat=lstatSync(dir);
        if (!stat.isDirectory()) throw invalid("Invalid project folder.");
        files=readdirSync(dir,{withFileTypes:true});
      } catch(e) { if(dir===this.root) throw e; this.skip("projects",relative(this.root,dir),e); return; }
      // by name, so that of two folders with the same project the same one is taken every time ("Study" before "Study copy")
      files.sort((a,b)=>a.name<b.name?-1:1);
      if (files.some(f=>f.name==="project.json" && f.isFile())) try {
        const meta=JSON.parse(load(join(dir,"project.json")));
        if (meta.format!==PROJECT_FORMAT) throw invalid("Unsupported project folder format in " + dir);
        const projectId=id(meta.id);
        if (projects.has(projectId)) throw invalid("Duplicate project folder for " + projectId + ". Use import to create a separate copy.");
        const p={...(meta.copiedFrom?{copiedFrom:id(meta.copiedFrom)}:{}),id:projectId,name:name(meta.name),workspace:meta.workspace===undefined?DEFAULT_WORKSPACE:id(meta.workspace),dir,device:stat.dev,inode:stat.ino,folder:relative(this.root,dir).split(sep).join("/"),workspaces:fileIds(join(dir,"scenes"))};
        const twice=p.workspaces.find(ws=>owners.has(ws));
        if(twice) throw invalid("Duplicate local workspace ID " + twice + ".");
        projects.set(p.id,p);
        for(const ws of p.workspaces) owners.set(ws,p);
      } catch(e) { this.skip("projects",relative(this.root,dir)||".",e); }
      for(const f of files) if(f.isDirectory() && !f.name.startsWith(".") && !reserved.has(f.name.toLowerCase())) walk(join(dir,f.name));
    };
    walk(this.root);
    this.index=projects; this.owners=owners;
  }
  private project(key:unknown) {
    const projectId=id(key);
    let p=this.index.get(projectId);
    // In the public sandbox the index is authoritative: an unknown ID never triggers a walk of the store.
    if ((!p && !this.publicMode) || (p && !sameFolder(p))) {this.refresh(); p=this.index.get(projectId);}
    if (!p) throw missing("project");
    return p;
  }
  private owner(ws:string) {
    let p=this.owners.get(ws);
    if (p && !sameFolder(p)) {this.refresh(); p=this.owners.get(ws);}
    return p;
  }
  owns(ws:string) {return !!this.owner(ws);}
  list():ProjectSummary[] {
    if (!this.publicMode) this.refresh();
    return [...this.index.values()].map(({id,name,folder,workspace})=>({id,name,folder,workspace})).sort((a,b)=>a.folder.localeCompare(b.folder));
  }
  /** What a caller may list: everything locally; only the shared workspace's projects in the public sandbox, where
   *  every other workspace opens only from its link. */
  listed():ProjectSummary[] { return this.publicMode ? this.list().filter(p=>p.workspace===DEFAULT_WORKSPACE) : this.list(); }
  /** True when the store holds no project yet (one that cannot be read is still one). */
  empty() { return !this.list().length && ![...this.problems.values()].includes("projects"); }
  private registryFile() { return join(this.root,"workspaces.json"); }
  private registry():WorkspaceSummary[] {
    const file=this.registryFile();
    if (!existsSync(file)) return [];
    this.problems.delete("workspaces workspaces.json");
    const listed:WorkspaceSummary[]=[];
    try {
      const raw=JSON.parse(load(file));
      if (!Array.isArray(raw)) throw invalid("Invalid workspaces.json.");
      for(const w of raw) try { listed.push({id:id(w?.id),name:name(w?.name)}); } catch(e) { this.skip("workspaces","workspaces.json",e); }
    } catch(e) { this.skip("workspaces","workspaces.json",e); }
    return listed;
  }
  /** Rewrites the list of workspace names. A list that could not be read in full is kept beside the new one first. */
  private register(change:(listed:WorkspaceSummary[])=>WorkspaceSummary[]) {
    const file=this.registryFile(), next=change(this.registry());
    if(this.problems.has("workspaces workspaces.json")) {
      renameSync(file,file+".damaged-"+Date.now()); this.problems.delete("workspaces workspaces.json");
      const known=new Set(next.map(w=>w.id));
      for(const p of this.index.values()) if(!known.has(p.workspace) && p.workspace!==DEFAULT_WORKSPACE && p.workspace!==DEMO_WORKSPACE) { known.add(p.workspace); next.push({id:p.workspace,name:"Workspace"}); }
    }
    write(file,next);
  }
  /** Every workspace. The default one appears while it holds a project or when no other exists. */
  workspaces():WorkspaceSummary[] {
    const listed=this.registry(), projects=this.list();
    const all=[...listed];
    // A workspace whose name was lost with workspaces.json still opens from its link: its projects know its ID.
    const known=new Set([...listed.map(w=>w.id),DEFAULT_WORKSPACE,DEMO_WORKSPACE]);
    for(const p of projects) if(!known.has(p.workspace)) { known.add(p.workspace); all.push({id:p.workspace,name:"Workspace"}); }
    if (!all.some(w=>w.id===DEFAULT_WORKSPACE) && (projects.some(p=>p.workspace===DEFAULT_WORKSPACE) || !all.length))
      all.unshift({id:DEFAULT_WORKSPACE,name:this.publicMode?"Shared":"My workspace"});
    return all;
  }
  private workspace(key:unknown) {
    const wsId=id(key), w=wsId===DEMO_WORKSPACE?DEMO:this.workspaces().find(x=>x.id===wsId);
    if (!w) throw missing("workspace");
    return w;
  }
  /** A workspace with its projects and their scenes, for the menus. */
  tree(key:unknown):WorkspaceTree {
    const w=this.workspace(key);
    // Every browser's demo scene sits in the demo workspace: never list them, or visitors could open each other's.
    if (w.id===DEMO_WORKSPACE) return {...w,projects:[]};
    const projects=[...this.index.values()].filter(p=>p.workspace===w.id).map(p=>({id:p.id,name:p.name,
      scenes:this.readableScenes(this.project(p.id)).map(s=>({id:s.record.arranged.id,name:s.record.arranged.label})).sort(byName)})).sort(byName);
    return {...w,projects};
  }
  /** The workspace and project that hold a scene. */
  location(ws:string):SceneLocation {
    const p=this.owner(ws); if(!p) throw missing("scene");
    const w=p.workspace===DEMO_WORKSPACE?DEMO:this.workspaces().find(x=>x.id===p.workspace) ?? {id:p.workspace,name:"Workspace"};
    return {workspace:w,project:{id:p.id,name:p.name}};
  }
  /** What an address `/workspaces/{id}` opens: a scene opens itself; a project its most recently changed scene; a workspace its most
   *  recently changed project's. "Changed" is the stored scene's file time; ties and unreadable times fall to the first by name. */
  link(key:unknown):LinkTarget {
    const key_=id(key);
    const changed=(p:Location,ws:string)=>{try{return statSync(join(p.dir,"scenes",ws+".json")).mtimeMs;}catch{return 0;}};
    const newest=(p:Location)=>{
      const scenes=this.readableScenes(p).map(s=>({id:s.record.arranged.id,name:s.record.arranged.label,at:changed(p,s.record.arranged.id)}));
      scenes.sort((a,b)=>b.at-a.at||byName(a,b));
      return scenes[0]&&{...scenes[0],project:p};
    };
    const done=(kind:LinkTarget["kind"],name:string,found:ReturnType<typeof newest>|null|undefined):LinkTarget=>{
      if(!found) throw missing("scene");
      const {workspace,project}=this.location(found.id);
      return {kind,id:key_,name,path:"/workspaces/"+key_,opens:{scene:{id:found.id,name:found.name},project,workspace}};
    };
    const owner=this.owner(key_), own=owner&&this.readable(owner,key_);
    if(owner) return done("scene",own?own.record.arranged.label:"",own&&{id:key_,name:own.record.arranged.label,at:0,project:owner});
    const proj=this.index.get(key_);
    if(proj) return done("project",proj.name,newest(proj));
    const w=this.workspace(key_);
    if(w.id===DEMO_WORKSPACE) throw missing("workspace");
    const best=[...this.index.values()].filter(p=>p.workspace===w.id).map(p=>({p,s:newest(p)})).filter(x=>x.s)
      .sort((a,b)=>b.s!.at-a.s!.at||byName(a.p,b.p))[0];
    return done("workspace",w.name,best?.s);
  }
  private meta(p:Location, change:Partial<Pick<Location,"name"|"workspace">>={}) {
    write(join(p.dir,"project.json"),{format:PROJECT_FORMAT,id:p.id,name:change.name??p.name,workspace:change.workspace??p.workspace,...(p.copiedFrom?{copiedFrom:p.copiedFrom}:{})});
  }
  private sceneCount() { return [...this.index.values()].reduce((n,p)=>n+p.workspaces.length,0); }
  /** Every command that makes a scene comes through here once, after its arguments were read and before anything is written. */
  private roomForCreation(allow?:Allow) {
    if (this.publicMode && this.sceneCount()>=LIMITS.workspacesMax) throw new ProjectError("full","The public sandbox is full.","Try again later or use a local installation.",503);
    if (allow && !allow()) throw new ProjectError("rate_limited","The creation limit has been reached. Try again later.","Use a workspace or scene you already have, or a local installation.",429);
  }
  /** A scene as everybody sees it: read with the library of today (scene-today.ts), from the first moment of a release. Its
   *  file is written so at its next change. */
  private scene(p:Location, ws:string):StoredScene {
    const s=this.stored(p,ws), record=this.current(s.record);
    return record===s.record ? s : {...s,sourceRevision:record.told.version,record};
  }
  private current(record:RoomRecord):RoomRecord { return follow(record,this.catalog,this.since); }
  private stored(p:Location, ws:string):StoredScene {
    if (!p.workspaces.includes(ws)) throw missing("scene");
    let raw;
    try { raw=JSON.parse(load(join(p.dir,"scenes",ws+".json"))); }
    catch { throw new RoomError("invalid_scene","The stored scene cannot be read.","Recover a complete copy of this scene."); }
    if (!object(raw) || !safeRevision(raw.sourceRevision)) throw invalid("Invalid folder scene revision.");
    if (!object(raw.record)) throw new RoomError("invalid_scene","The stored scene has no record.","Recover a complete copy of this scene.");
    const record=parseRoom(JSON.stringify(raw.record));
    if (record.arranged.id!==ws) throw invalid("Workspace ID differs from its scene filename.");
    return {portableId:id(raw.portableId),sourceRevision:Number(raw.sourceRevision),record};
  }

  /** The one writer of a scene file: its record (stored as its scene of parts, storedRecord), in one atomic write. Returns
   *  the record as a later read gives it, which is what is published and answered. */
  private writeScene(file:string, head:{portableId:string;sourceRevision:number}, record:RoomRecord, text?:string):RoomRecord {
    text??=storedRecord(record).text;
    const read=parseRoom(text);
    atom(file,sceneFile(head,record,text));
    return read;
  }
  /** The one writer of a named version's file (versionFile), in one atomic write, checked as it is read. */
  private writeVersion(file:string, v:{id:string;name:string}, w:Written) {
    const text=versionFile(v,w);
    this.versionRecord(JSON.parse(text));
    atom(file,text);
  }
  /** A named version's scene as a stored scene's is read (parseRoom: the form, the room's shape). Throws when it
   *  is not well formed. */
  private versionRecord(raw:unknown):RoomRecord {
    if(!object(raw) || !object(raw.arranged) || !object(raw.told)) throw new RoomError("invalid_scene","The named version holds no scene.","Recover a complete copy of this version.");
    const {arranged,told}=raw as Record<string,unknown>, version=(told as {version?:unknown}).version;
    return parseRoom(JSON.stringify({arranged,told,history:[],historyStart:Number.isSafeInteger(version)?version:0}));
  }
  /** The named versions as they are stored: each with its scene's record. */
  private storedVersions(p:Location) {
    return fileIds(join(p.dir,"versions")).map(v=>{ const raw=JSON.parse(load(join(p.dir,"versions",v+".json"))); return {id:String(raw.id),name:String(raw.name),record:this.versionRecord(raw)}; });
  }
  private scenes(p:Location) {return p.workspaces.map(ws=>this.scene(p,ws));}
  /** The scene, or null and one more in the count when it cannot be read. */
  private readable(p:Location, ws:string):StoredScene|null {
    try { const stored=this.scene(p,ws); this.problems.delete("scenes "+ws); return stored; }
    catch(e) { this.skip("scenes",ws,e); return null; }
  }
  /** For menus and lists: one unreadable scene must not hide its neighbours. A package or a comparison takes `scenes`, which
   *  refuses, so that nothing is left out of a copy in silence. */
  private readableScenes(p:Location) {return p.workspaces.flatMap(ws=>this.readable(p,ws)??[]);}
  /** The named versions as a package carries them: {id, name, scene} with the scene as it is stored, read with the library of
   *  today as a scene is. */
  private versions(p:Location):NamedVersion[] {
    return this.storedVersions(p).map(v=>({id:v.id,name:v.name,scene:followed(formOf(v.record),this.catalog).written}));
  }
  private attachment(p:Location) {
    const path=join(p.dir,"assessment.json");
    return existsSync(path)? JSON.parse(load(path)):undefined;
  }
  readAssessment(ws:string) {const p=this.owner(ws); if (!p) throw missing("scene"); return this.attachment(p);}
  writeAssessment(ws:string,data:unknown) {
    const p=this.owner(ws); if (!p) throw missing("scene");
    const value=JSON.stringify(data);
    if (this.publicMode && Buffer.byteLength(value)>8*1024*1024) throw new RoomError("assessment_limit","Saved assessments for this project are full.","Export saved results and start another project.");
    atom(join(p.dir,"assessment.json"),value);
  }
  portableId(ws:string) {const p=this.owner(ws); return p?this.scene(p,ws).portableId:ws;}
  read(ws:string) {
    const p=this.owner(ws); if(!p) throw missing("scene");
    return this.scene(p,ws).record;
  }
  /** The stored scene, for an edit that `save` then writes: read and parsed once, within one synchronous step. */
  open(ws:string):StoredScene {
    const p=this.owner(ws); if(!p) throw missing("scene");
    return this.scene(p,ws);
  }
  save(stored:StoredScene, changed:RoomRecord):RoomRecord {
    const ws=changed.arranged.id, p=this.owner(ws); if(!p) throw missing("scene");
    const {record,text}=storedRecord(changed);
    if (this.publicMode) {
      // The limit is on the scene itself. Its undo history is bounded on its own (storedRecord) and not counted, or a scene
      // would lock after 157 cabling edits. A scene over the limit may still be made smaller.
      // the public limit counts assets (DESIGN-v6 section 7)
      const weight=({arranged,told}:Written)=>Buffer.byteLength(JSON.stringify({arranged,told})), bytes=weight(record), was=stored.record;
      const assets=(s:Written)=>sceneView(s,this.catalog).assets.length, now=assets(record);
      if ((now>LIMITS.sceneInstances && now>=assets(was)) || (bytes>LIMITS.sceneBytes && bytes>=weight(was)))
        throw new RoomError("scene_limit","The scene reached the public storage limit.","Remove objects or continue on a local installation.");
    }
    return this.current(this.writeScene(join(p.dir,"scenes",ws+".json"),{portableId:stored.portableId,sourceRevision:record.told.version},record,text));
  }
  edit(ws:string, mutate:(old:RoomRecord)=>RoomRecord) {
    const stored=this.open(ws), record=mutate(stored.record);
    return record===stored.record?record:this.save(stored,record);
  }
  private snapshot(p:Location):ProjectSnapshot {
    const assessment=this.attachment(p);
    return snapshotOrder({id:p.id,name:p.name,markdown:load(join(p.dir,"project.md")),scenes:this.scenes(p).map(portable),versions:this.versions(p),...(assessment===undefined?{}:{assessment})});
  }
  private async assessmentValidator() { return (await import("./assessment.ts")).validateAssessmentAttachment; }
  private async withSnapshot<T>(p:Location, run:(current:ProjectSnapshot)=>T):Promise<T> {
    // An await may permit another editor to change the project. Read again inside the synchronous commit interval.
    const validator=await (existsSync(join(p.dir,"assessment.json")) ? this.assessmentValidator():undefined);
    p=this.project(p.id);
    const project=this.snapshot(p);
    if(project.assessment!==undefined && !validator) return this.withSnapshot(p,run);
    if(project.assessment!==undefined) validator!(project.assessment,project.scenes.map(s=>s.arranged.id));
    return run(project);
  }
  private async detail(p:Location):Promise<ProjectDetail> {
    return this.withSnapshot(p,s=>({
      id:p.id,name:s.name,folder:this.project(p.id).folder,workspace:p.workspace,markdown:s.markdown,
      scenes:this.readableScenes(this.project(p.id)).map(v=>({id:v.record.arranged.id,portable:v.portableId,name:v.record.arranged.label,revision:v.record.told.version})),
      versions:s.versions.map(v=>({id:v.id,name:v.name,scene:v.scene.arranged.id,revision:v.scene.told.version})),
    }));
  }
  private defaultFolder(label:string) {
    const base=folderLabel(label);
    let folder=reserved.has(base.toLowerCase())?base+" project":base;
    const first=folder;
    for(let i=2;existsSync(join(this.root,folder));i++) folder=first+" ("+i+")";
    return folder;
  }
  private atDestination<T>(folder:string, fn:(dest:string)=>T) {
    const parts=safeFolder(folder).split("/"), created:string[]=[];
    let parent=this.root;
    try {
      for(const part of parts.slice(0,-1)) {
        parent=join(parent,part);
        if(!existsSync(parent)) { mkdir(parent); created.push(parent); }
        if(!lstatSync(parent).isDirectory()) throw invalid("A parent folder must be a real directory.");
      }
      const dest=join(parent,parts.at(-1)!);
      if(existsSync(dest)) throw conflict("The destination folder already exists.","Choose a new folder name inside the projects directory.");
      return fn(dest);
    } catch(e) {
      for(const dir of created.reverse()) {try{rmdirSync(dir);}catch{/* Do not remove user files. */}}
      throw e;
    }
  }
  /** Installs a project: a package's scenes of parts as this installation reads them, each under a new live id (its portable
   *  id and source revision beside it): at revision 0, or, when the library took something from it (`lost`, by portable id),
   *  at revision 1 with the one history entry that says what went; and `fresh` records (a new project's, newRoom's) as they
   *  are. */
  private install(project:ProjectSnapshot, folder:string, copiedFrom?:string, workspace=DEFAULT_WORKSPACE, fresh:RoomRecord[]=[], lost=new Map<string,string[]>()) {
    return this.atDestination(folder,dest=>{
      const stage=mkdtempSync(join(this.dataDir,".project-stage-")), at=new Date().toISOString();
      try {
        for(const sub of ["scenes","versions"]) mkdir(join(stage,sub));
        write(join(stage,"project.json"),{format:PROJECT_FORMAT,id:project.id,name:project.name,workspace,...(copiedFrom?{copiedFrom}:{})});
        atom(join(stage,"project.md"),project.markdown);
        for(const {arranged,told} of project.scenes) {
          const live=randomUUID(), went=lost.get(arranged.id), w:Written={arranged:{...arranged,id:live},told:{...told,version:0}};
          this.writeScene(join(stage,"scenes",live+".json"),{portableId:arranged.id,sourceRevision:told.version},went ? cleared(w,went,at) : recordOf(w,[]));
        }
        for(const record of fresh) this.writeScene(join(stage,"scenes",record.arranged.id+".json"),{portableId:randomUUID(),sourceRevision:0},record);
        for(const v of project.versions) this.writeVersion(join(stage,"versions",v.id+".json"),v,v.scene);
        if(project.assessment!==undefined) write(join(stage,"assessment.json"),project.assessment);
        renameSync(stage,dest);
      } finally {rmSync(stage,{recursive:true,force:true});}
    });
  }
  private template(raw:unknown) {
    if(raw!==undefined && raw!=="demo" && raw!=="small" && raw!=="empty") throw invalid("Choose the template empty, demo or small.");
    return raw==="demo"||raw==="small"?raw:"empty" as const;
  }
  /** A new project with one scene, inside a workspace. Returns the project and its scene. */
  private createProject(workspace:string, title:string|undefined, sceneName:string|undefined, template:RoomTemplate, folder?:unknown, record?:unknown) {
    const used=[...this.index.values()].filter(p=>p.workspace===workspace).map(p=>p.name);
    const projectName=title===undefined?nextName("My project","Project",used):name(title);
    // its scene is newRoom's scene of parts, written as it is (as project.scene writes one), never through the flat form
    const scene=newRoom(randomUUID(),name(sceneName??"Scene 1"),this.catalog,template);
    const p:ProjectSnapshot={id:randomUUID(),name:projectName,markdown:markdown(record??("# "+projectName+"\n")),scenes:[],versions:[]};
    this.install(p,folder===undefined?this.defaultFolder(projectName):safeFolder(folder),undefined,workspace,[scene]);
    this.refresh();
    // The live scene ID (the link that opens it) differs from the portable ID that a package carries.
    return {project:p.id,scene:this.project(p.id).workspaces[0]!};
  }
  async run(command:string,a:Record<string,unknown>,allow?:Allow):Promise<unknown> {
    if(this.publicMode && !PUBLIC_COMMANDS.has(command))
      throw new ProjectError("local_only","This command is available on a local installation only.","Run Synergon locally to manage project files, versions and transfers.",403);
    if(command==="project.list") return {projects:this.listed()};
    if(command==="link.for") return this.link(a.id);
    if(command==="project.import") return this.import(a);
    if(command==="demo.open") {
      // With the browser's own demo scene: reset it to the furnished default (a new revision, an empty undo history)
      // and return it. Without one: make a demo scene for this browser. Opening the demo always resets the visitor's own demo
      // scene to the furnished default of today's library (owner's decision: nothing of it is kept, the demo is a fresh start each time).
      if(a.scene!==undefined) {
        const ws=id(a.scene), p=this.owner(ws);
        if(!p || p.workspace!==DEMO_WORKSPACE) throw new ProjectError("not_demo","That scene is not a demo scene.","Call demo.open without a scene for a new demo.",404);
        // a demo scene that cannot be read counts as gone: the browser then gets a new one
        const stored=this.readable(p,ws);
        if(!stored) throw new ProjectError("not_demo","That demo scene cannot be read.","Call demo.open without a scene for a new demo.",404);
        const next=stored.record.told.version+1, fresh=newRoom(ws,"Control room",this.catalog,this.demoTemplate);
        const record=recordOf({arranged:fresh.arranged,told:{...fresh.told,version:next}},[],next);
        this.publish(this.writeScene(join(p.dir,"scenes",ws+".json"),{portableId:stored.portableId,sourceRevision:next},record));
        return {scene:ws,reset:true};
      }
      this.roomForCreation(allow);
      return {scene:this.createProject(DEMO_WORKSPACE,"Demo","Control room",this.demoTemplate).scene,reset:false};
    }
    if(command==="workspace.create") {
      const listed=this.workspaces();
      // In the public sandbox every visitor's first workspace is "My workspace": a count would reveal how many others exist.
      const title=a.name!==undefined?name(a.name):this.publicMode?"My workspace":nextName("My workspace","Workspace",listed.map(w=>w.name));
      const workspace={id:randomUUID(),name:title}, template=this.template(a.template);
      this.roomForCreation(allow);
      this.register(listed=>[...listed,workspace]);
      return {workspace:workspace.id,...this.createProject(workspace.id,undefined,template==="demo"?"Control room":undefined,template)};
    }
    if(command==="workspace.rename") {
      const w=this.workspace(a.workspace), title=name(a.name);
      if(w.id===DEMO_WORKSPACE) throw notInDemo();
      this.register(listed=>listed.some(x=>x.id===w.id)?listed.map(x=>x.id===w.id?{...x,name:title}:x):[...listed,{id:w.id,name:title}]);
      return this.tree(w.id);
    }
    if(command==="project.create") {
      const workspace=this.workspace(a.workspace??DEFAULT_WORKSPACE).id;
      // The demo workspace holds one scene per browser and is never listed: a project put there could not be found again.
      if(workspace===DEMO_WORKSPACE) throw notInDemo();
      if(a.name!==undefined) name(a.name);
      if(a.sceneName!==undefined) name(a.sceneName);
      if(a.folder!==undefined) safeFolder(a.folder);
      this.template(a.template); this.roomForCreation(allow);
      const made=this.createProject(workspace,a.name as string|undefined,a.sceneName as string|undefined,this.template(a.template),a.folder,a.markdown);
      return {...await this.detail(this.project(made.project)),scene:made.scene};
    }
    if(command==="scene.rename") {
      const ws=id(a.scene), title=name(a.name);
      const record=this.edit(ws,old=>({...old,arranged:{...old.arranged,label:title}}));
      this.publish(record);
      return {id:ws,name:title};
    }
    const p=command==="project.open" && a.scene!==undefined ? this.owner(id(a.scene)):this.project(a.project);
    if(!p) throw missing("project for scene");
    if(command==="project.open") return this.detail(p);
    if(command==="project.move") {
      const folder=safeFolder(a.folder);
      if(folder===p.folder) return this.detail(p);
      if(folder.startsWith(p.folder+"/")) throw invalid("Cannot move a project inside itself.");
      this.atDestination(folder,dest=>renameSync(p.dir,dest)); this.refresh();
    } else if(command==="project.rename") {
      this.meta(p,{name:name(a.name)}); this.refresh();
    } else if(command==="project.record") {
      if(load(join(p.dir,"project.md"))!==a.previous) throw conflict("The project record changed.","Reopen the project, merge your edits and save again.");
      atom(join(p.dir,"project.md"),markdown(a.markdown));
    } else if(command==="project.scene") {
      if(p.workspace===DEMO_WORKSPACE) throw notInDemo();
      const used=this.readableScenes(p).map(s=>s.record.arranged.label), title=a.name===undefined?nextName("Scene 1","Scene",used):name(a.name), template=this.template(a.template);
      this.roomForCreation(allow);
      const record=newRoom(randomUUID(),title,this.catalog,template);
      this.writeScene(join(p.dir,"scenes",record.arranged.id+".json"),{portableId:randomUUID(),sourceRevision:0},record); this.refresh();
      return {...await this.detail(this.project(p.id)),scene:record.arranged.id};
    } else if(command==="project.save") {
      const key=id(a.scene), stored=this.scenes(p).find(s=>s.portableId===key || s.record.arranged.id===key);
      if(!stored) throw missing("scene");
      if(a.expectedVersion!==undefined && a.expectedVersion!==stored.record.told.version) throw conflict("The scene changed.","Read its revision before saving.");
      const v={id:randomUUID(),name:name(a.name)};
      this.writeVersion(join(p.dir,"versions",v.id+".json"),v,portable(stored));
    } else if(command==="project.restore" || command==="project.compare") {
      const versions=this.versions(p), key=id(a.version), version=versions.find(v=>v.id===key);
      if(!version) throw missing("named version");
      const stored=this.scenes(p).find(s=>s.portableId===version.scene.arranged.id);
      if(!stored) throw missing("scene");
      if(command==="project.compare") {
        const other=a.other!==undefined?versions.find(v=>v.id===id(a.other)):undefined;
        if(a.other!==undefined && (!other || other.scene.arranged.id!==version.scene.arranged.id)) throw invalid("Choose another version of the same scene.");
        return compare(version.scene,other?.scene??portable(stored),catalogBuilds(this.catalog.releases));
      }
      if(a.expectedVersion!==stored.record.told.version) throw conflict("The scene changed or its revision was omitted.","Read its current revision before restoring.");
      const {arranged,told}=version.scene, next=stored.record.told.version+1;
      // the whole scene exactly as saved, design decisions included; its history is the restore's own entry: an undo then
      // says why there is nothing before it
      const record=restoredRecord({arranged:{...arranged,id:stored.record.arranged.id},told:{...told,version:next}},{id:version.id,name:version.name,at:new Date().toISOString()});
      this.publish(this.writeScene(join(p.dir,"scenes",record.arranged.id+".json"),{portableId:stored.portableId,sourceRevision:next},record));
    } else if(command==="project.export") {
      return this.withSnapshot(p,makePackage);
    } else throw invalid("Unknown project command.");
    return this.detail(this.project(p.id));
  }
  /** A package read with this installation's library at the door (resolvePackage): what it does not have goes from the scenes
   *  and named versions, the reply names it (`lost`), and each scene that lost something says so on its page. */
  private async import(a:Record<string,unknown>) {
    const raw=inspectPackage(a.package);
    const assessment=raw.assessment!==undefined?await import("./assessment.ts"):undefined;
    if(assessment) assessment.validateAssessmentAttachment(raw.assessment,raw.scenes.map(s=>s.arranged.id));
    const {project,lost,went}=resolvePackage(raw,this.catalog), told:{lost?:ImportLost[]}=lost.length?{lost}:{};
    if(a.separateCopy!==undefined && typeof a.separateCopy!=="boolean") throw invalid("separateCopy must be a boolean.");
    const folder=a.folder!==undefined?safeFolder(a.folder):undefined;
    this.refresh();
    const existing=this.index.get(project.id);
    if(existing) {
      const incoming=snapshotOrder(project);
      const match=[existing,...[...this.index.values()].filter(p=>p.copiedFrom===project.id)]
        .find(p=>isDeepStrictEqual(this.snapshot(p),{...incoming,id:p.id}));
      if(match) return {status:"unchanged",project:await this.detail(match),...told};
      if(!a.separateCopy) throw new ProjectError("project_conflict","A different project with ID "+project.id+" already exists.","Import again with separateCopy: true to keep both projects (in the page: Import as separate copy).",409);
    }
    const result=existing?{...project,id:randomUUID()}:project;
    this.install(result,folder??this.defaultFolder(result.name),existing?project.id:undefined,a.workspace===undefined?DEFAULT_WORKSPACE:this.workspace(a.workspace).id,[],went);
    this.refresh();
    return {status:existing?"copied":"imported",project:await this.detail(this.project(result.id)),...told};
  }
}
/** A stored scene's things as compare reads them (DESIGN-v6 §6): each by its id, wherever it stands, without what stands in
 *  it and without its stored place (`at`); in place of that, its room place as the view reads it, so a moved workstation
 *  shows as its assets' room places and an agent reads the numbers of `state`: an asset's x, y and yaw; a person's seat
 *  or stand, with its aims inside (not its `reaches`, nor which body draws it); an opening's offset along its wall and its
 *  two room ends (a, b, DESIGN-v7 m5). */
function comparable({arranged,told}:Written,builds:Builds) {
  const own=new Map<string,Record<string,any>>(), place=new Map<string,Record<string,unknown>>();
  const walk=(of:Readonly<Record<string,Thing>>)=>{ for(const [id,{parts,at:_,...thing}] of Object.entries(of)) { own.set(id,thing); if(parts) walk(parts); } };
  walk(arranged.parts);
  const v=viewScene(arranged,told,builds);
  for(const a of v.assets) place.set(a.id,{x:a.x,y:a.y,yaw:a.yaw});
  for(const {id,label:_,state:__,...p} of v.people) place.set(id,p);
  for(const o of v.openings) place.set(o.id,{offset:o.from,a:o.a,b:o.b});
  const thing=(id:string)=>{
    const t=own.get(id); if(!t) return undefined;
    if(t.is!=="person") return {...t,...place.get(id)};
    const {set:_s,...rest}=t, {drawn_by:_d,reaches:_r,...set}=t.set??{};
    return {...rest,...(Object.keys(set).length>0 && {set}),...place.get(id)};
  };
  return {thing,place};
}
/** Two stored scenes compared on the form: what the package's difference finds changed (the scene's label, a thing, a
 *  section's entry) and the things whose room place moved with what they stand in, each by its path with its value before
 *  and after: `label`, `conditions/…`, `connections/<id>/…`, `parts/<id>/…` (comparable), then what is told, `design/…`
 *  and `runs/…`. */
function compare(a:Written,b:Written,builds:Builds) {
  const changes:{path:string;before:unknown;after:unknown}[]=[];
  const walk=(path:string,a:unknown,b:unknown)=>{
    if(isDeepStrictEqual(a,b)) return;
    if(object(a)&&object(b)) for(const key of [...new Set([...Object.keys(a),...Object.keys(b)])].sort()) walk(path+"/"+key,a[key],b[key]);
    else changes.push({path,before:a??null,after:b??null});
  };
  const [x,y]=[comparable(a,builds),comparable(b,builds)], {came,gone,other}=difference(a.arranged,b.arranged), found=[...came,...gone,...other];
  const isThing=(k:string)=>x.thing(k)!==undefined || y.thing(k)!==undefined;
  const moved=[...new Set([...x.place.keys(),...y.place.keys()])].filter(id=>!isDeepStrictEqual(x.place.get(id),y.place.get(id)));
  const before=a.arranged as unknown as Record<string,any>, after=b.arranged as unknown as Record<string,any>;
  for(const k of found.filter(k=>!isThing(k) && !k.includes("."))) walk(k,before[k],after[k]);
  for(const k of found.filter(k=>!isThing(k) && k.includes(".")).sort()) { const at=k.indexOf("."), section=k.slice(0,at), entry=k.slice(at+1); walk(section+"/"+entry,before[section]?.[entry],after[section]?.[entry]); }
  for(const id of [...new Set([...found.filter(isThing),...moved])].sort()) walk("parts/"+id,x.thing(id),y.thing(id));
  walk("design",a.told.design,b.told.design); walk("runs",a.told.runs,b.told.runs);
  return {scene:a.arranged.id,fromRevision:a.told.version,toRevision:b.told.version,changes};
}
