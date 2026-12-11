"use client";
import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { getSupabase } from "@/lib/supabase";

type Agent={id:string;agent_number:string|null;display_name:string;branch_id:string|null;role:string;status:string;section:string|null;headline:string|null;bio:string|null;avatar_path:string|null};
type Branch={id:string;name:string};
type Affiliation={id:string;name:string};
export default function AgentsPage(){
 const [agents,setAgents]=useState<Agent[]>([]),[branches,setBranches]=useState<Branch[]>([]),[affiliations,setAffiliations]=useState<Affiliation[]>([]);
 const [branchLinks,setBranchLinks]=useState<Record<string,string>>({}),[affiliationLinks,setAffiliationLinks]=useState<Record<string,string[]>>({});
 const [search,setSearch]=useState(""),[branch,setBranch]=useState("all"),[section,setSection]=useState("all"),[affiliation,setAffiliation]=useState("all");
 const [loading,setLoading]=useState(true),[notice,setNotice]=useState("");
 useEffect(()=>{let live=true;(async()=>{const db=getSupabase();const {data:{user}}=await db.auth.getUser();if(!user){window.location.href="/login";return;}
 const {data:me}=await db.from("profiles").select("id,status").eq("id",user.id).maybeSingle();if(!me||me.status!=="Active"){window.location.href="/login";return;}
 const [p,b,a,pa]=await Promise.all([
  db.from("profiles").select("id,agent_number,display_name,branch_id,role,status,section,headline,bio,avatar_path").eq("status","Active").order("agent_number",{ascending:true}),
  db.from("branches").select("id,name").order("name"),
  db.from("affiliations").select("id,name").order("name"),
  db.from("profile_affiliations").select("profile_id,affiliation_id")
 ]);
 if(!live)return;if(p.error||b.error||a.error||pa.error){setNotice([p.error,b.error,a.error,pa.error].find(Boolean)?.message??"Unable to load the directory.");}
 setAgents((p.data??[]) as Agent[]);setBranches((b.data??[]) as Branch[]);setAffiliations((a.data??[]) as Affiliation[]);
 setBranchLinks(Object.fromEntries((b.data??[]).map(x=>[x.id,x.name])));
 const links:Record<string,string[]>={};(pa.data??[]).forEach(x=>{(links[x.profile_id]??=[]).push(x.affiliation_id)});setAffiliationLinks(links);setLoading(false);
 })();return()=>{live=false}},[]);
 const visible=useMemo(()=>agents.filter(x=>{
  const term=search.trim().toLowerCase();const matches=!term||[x.display_name,x.agent_number??"",x.headline??"",x.section??""].some(v=>v.toLowerCase().includes(term));
  return matches&&(branch==="all"||x.branch_id===branch)&&(section==="all"||x.section===section)&&(affiliation==="all"||(affiliationLinks[x.id]??[]).includes(affiliation));
 }),[agents,search,branch,section,affiliation,affiliationLinks]);
 const sections=Array.from(new Set(agents.map(x=>x.section).filter((x):x is string=>Boolean(x)))).sort();
 return <main className="memberPage"><header className="memberHeader"><div><div className="memberKicker">ADOLESTAR / MEMBER NETWORK</div><h1>AGENT DIRECTORY</h1><p>One network. Every active member.</p></div><div className="memberActions"><Link href="/">Headquarters</Link><Link href="/my-profile">My profile</Link></div></header>
 <section className="directoryIntro"><div><span className="memberKicker">GLOBAL ROSTER</span><h2>People of the Agency</h2><p>Browse active members by name, agent number, branch, section, or affiliation.</p></div><div className="directoryCount"><strong>{agents.length}</strong><span>ACTIVE MEMBERS</span></div></section>
 <section className="directoryFilters"><input aria-label="Search members" placeholder="Search name, agent number, headline…" value={search} onChange={e=>setSearch(e.target.value)}/><select aria-label="Filter by branch" value={branch} onChange={e=>setBranch(e.target.value)}><option value="all">All branches</option>{branches.map(x=><option key={x.id} value={x.id}>{x.name}</option>)}</select><select aria-label="Filter by section" value={section} onChange={e=>setSection(e.target.value)}><option value="all">All sections</option>{sections.map(x=><option key={x} value={x}>{x}</option>)}</select><select aria-label="Filter by affiliation" value={affiliation} onChange={e=>setAffiliation(e.target.value)}><option value="all">All affiliations</option>{affiliations.map(x=><option key={x.id} value={x.id}>{x.name}</option>)}</select></section>
 {notice&&<p className="memberNotice">{notice}</p>}{loading?<p className="memberEmpty">Loading the member directory…</p>:visible.length===0?<p className="memberEmpty">No active members match those filters.</p>:<section className="agentGrid">{visible.map(agent=><Link className="agentCard" href={`/agents/${agent.id}`} key={agent.id}><div className="agentPortrait">{agent.avatar_path?<span>PROFILE IMAGE</span>:<span className="agentMonogram">{agent.display_name.slice(0,1).toUpperCase()}</span>}<i/></div><div className="agentCardBody"><div className="agentNumber">{agent.agent_number??"NUMBER PENDING"}</div><h3>{agent.display_name}</h3><p>{agent.headline||agent.role}</p><div className="agentMeta"><span>{agent.branch_id?branchLinks[agent.branch_id]??"Branch pending":"Unassigned"}</span>{agent.section&&<span>SECTION {agent.section}</span>}</div><div className="agentTags">{(affiliationLinks[agent.id]??[]).map(id=><small key={id}>{affiliations.find(a=>a.id===id)?.name}</small>)}</div></div></Link>)}</section>}
 <footer className="memberFooter">HOS CENTRAL · INTERNAL MEMBER DIRECTORY · ACTIVE MEMBERS ONLY</footer></main>
}
