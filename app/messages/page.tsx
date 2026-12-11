"use client";
import { FormEvent, useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { ArrowLeft, MessageCircle, Plus, Send, Users, Megaphone, Hash, RefreshCw, X } from "lucide-react";
import { getSupabase } from "@/lib/supabase";

type Profile={id:string;display_name:string;agent_number:string|null;status:string;role?:string};
type Conversation={id:string;name:string;kind:"direct"|"group"|"announcement";created_at:string};
type Message={id:string;conversation_id:string;sender_id:string;body:string;created_at:string;moderation_status:string};
type Announcement={id:string;title:string;body:string;created_at:string;branch_id:string|null};
const panel:React.CSSProperties={border:"1px solid #302d27",background:"linear-gradient(145deg,#151412,#0e0e0d)",borderRadius:10};
const gold="#d8bb83", muted="#aaa398";

export default function MessagesPage(){
 const [db]=useState(()=>getSupabase());
 const [me,setMe]=useState<Profile|null>(null),[people,setPeople]=useState<Profile[]>([]),[conversations,setConversations]=useState<Conversation[]>([]);
 const [members,setMembers]=useState<Record<string,string[]>>({}),[active,setActive]=useState(""),[messages,setMessages]=useState<Message[]>([]);
 const [names,setNames]=useState<Record<string,Profile>>({}),[draft,setDraft]=useState(""),[busy,setBusy]=useState(false),[loading,setLoading]=useState(true),[notice,setNotice]=useState("");
 const [tab,setTab]=useState<"direct"|"group"|"announcement">("group"),[search,setSearch]=useState("");
 const [previews,setPreviews]=useState<Record<string,Message>>({}),[unread,setUnread]=useState<Record<string,number>>({});
 const [announcements,setAnnouncements]=useState<Announcement[]>([]);
 const [showCreate,setShowCreate]=useState(false),[channelName,setChannelName]=useState(""),[selectedMembers,setSelectedMembers]=useState<string[]>([]),[memberSearch,setMemberSearch]=useState("");\n const [showAnnouncement,setShowAnnouncement]=useState(false),[announcementTitle,setAnnouncementTitle]=useState(""),[announcementBody,setAnnouncementBody]=useState("");
 const isAdmin=me?.role==="Administrator"||me?.role==="Super Administrator";
 const load=useCallback(async()=>{
  setNotice("");
  const {data:{user}}=await db.auth.getUser();
  if(!user){window.location.href="/login";return;}
  const {data:mine,error:meError}=await db.from("profiles").select("id,display_name,agent_number,status,role").eq("id",user.id).maybeSingle();
  if(meError||!mine||mine.status!=="Active"){setNotice(meError?.message??"Active member access is required.");setLoading(false);return;}
  setMe(mine as Profile);
  const {data:cm,error:cmError}=await db.from("conversation_members").select("conversation_id,profile_id").eq("profile_id",user.id);
  if(cmError){setNotice(cmError.message);setLoading(false);return;}
  const ids=(cm??[]).map(x=>x.conversation_id);
  const {data:cs,error:cError}=ids.length?await db.from("conversations").select("id,name,kind,created_at").in("id",ids).order("created_at",{ascending:false}):{data:[],error:null};
  if(cError){setNotice(cError.message);setLoading(false);return;}
  const conv=(cs??[]) as Conversation[];setConversations(conv);
  const {data:allMembers,error:mError}=ids.length?await db.from("conversation_members").select("conversation_id,profile_id").in("conversation_id",ids):{data:[],error:null};
  if(mError)setNotice(mError.message);
  const grouped:Record<string,string[]>={};for(const row of allMembers??[])(grouped[row.conversation_id]??=[]).push(row.profile_id);setMembers(grouped);
  const profileIds=[...new Set([user.id,...(allMembers??[]).map(x=>x.profile_id)])];
  const {data:ps}=await db.from("profiles").select("id,display_name,agent_number,status,role").in("id",profileIds);
  const map:Record<string,Profile>={};for(const p of ps??[])map[p.id]=p as Profile;setNames(map);
  const {data:directory}=await db.from("profiles").select("id,display_name,agent_number,status,role").eq("status","Active").neq("id",user.id).order("display_name");
  setPeople((directory??[]) as Profile[]);
  if(ids.length){
   const {data:recent}=await db.from("messages").select("id,conversation_id,sender_id,body,created_at,moderation_status").in("conversation_id",ids).eq("moderation_status","visible").order("created_at",{ascending:false}).limit(1500);
   const rows=(recent??[]) as Message[], latest:Record<string,Message>={},counts:Record<string,number>={};
   for(const m of rows){if(!latest[m.conversation_id])latest[m.conversation_id]=m;}
   const ownReceipts=rows.length?await db.from("message_reads").select("message_id").eq("profile_id",user.id).in("message_id",rows.map(m=>m.id)):{data:[]};
   const readSet=new Set((ownReceipts.data??[]).map(r=>r.message_id));
   for(const m of rows)if(m.sender_id!==user.id&&!readSet.has(m.id))counts[m.conversation_id]=(counts[m.conversation_id]??0)+1;
   setPreviews(latest);setUnread(counts);
  }else{setPreviews({});setUnread({});}
  const {data:noticeRows,error:noticeError}=await db.from("announcements").select("id,title,body,created_at,branch_id").order("created_at",{ascending:false}).limit(100);
  if(noticeError)setNotice(noticeError.message);setAnnouncements((noticeRows??[]) as Announcement[]);
  setActive(current=>conv.some(c=>c.id===current)?current:(conv[0]?.id??""));
  setLoading(false);
 },[db]);
 useEffect(()=>{void load();},[load]);
 useEffect(()=>{
  if(!active)return;
  let alive=true;
  const refresh=async()=>{const {data,error}=await db.from("messages").select("id,conversation_id,sender_id,body,created_at,moderation_status").eq("conversation_id",active).eq("moderation_status","visible").order("created_at",{ascending:true}).limit(200);if(!alive)return;if(error)setNotice(error.message);else{setMessages((data??[]) as Message[]);if(me&&data?.length){const receipts=data.filter(m=>m.sender_id!==me.id).map(m=>({message_id:m.id,profile_id:me.id}));if(receipts.length)await db.from("message_reads").upsert(receipts,{onConflict:"message_id,profile_id"});setUnread(current=>({...current,[active]:0}));}}};
  void refresh();
  const channel=db.channel("hos-messages-"+active).on("postgres_changes",{event:"INSERT",schema:"public",table:"messages",filter:"conversation_id=eq."+active},()=>{void refresh();}).subscribe();
  return()=>{alive=false;void db.removeChannel(channel);};
 },[db,active,me]);
 const current=conversations.find(c=>c.id===active);
 const title=(c:Conversation)=>c.kind==="direct"?(members[c.id]??[]).filter(id=>id!==me?.id).map(id=>names[id]?.display_name??"Member").join(", ")||"Direct conversation":c.name;
 const visible=conversations.filter(c=>c.kind===tab && title(c).toLowerCase().includes(search.toLowerCase()));
 const matchingPeople=people.filter(p=>p.display_name.toLowerCase().includes(search.toLowerCase())||(p.agent_number??"").toLowerCase().includes(search.toLowerCase()));
 const filteredDirectory=people.filter(p=>p.display_name.toLowerCase().includes(memberSearch.toLowerCase())||(p.agent_number??"").toLowerCase().includes(memberSearch.toLowerCase()));
 async function openDirect(person:Profile){setBusy(true);setNotice("");const {data,error}=await db.rpc("start_direct_conversation",{target_profile_id:person.id});if(error)setNotice(error.message);else{await load();setActive(data as string);setTab("direct");}setBusy(false);}
 async function send(e:FormEvent){e.preventDefault();if(!draft.trim()||!active||busy)return;setBusy(true);setNotice("");const {data:{user}}=await db.auth.getUser();const {error}=await db.from("messages").insert({conversation_id:active,sender_id:user?.id,body:draft.trim()});if(error)setNotice(error.message);else{setDraft("");await load();}setBusy(false);}
 async function publishAnnouncement(e:FormEvent){e.preventDefault();if(!isAdmin||!announcementTitle.trim()||!announcementBody.trim()||busy)return;setBusy(true);setNotice("");const {data:{user}}=await db.auth.getUser();const {error}=await db.from("announcements").insert({title:announcementTitle.trim(),body:announcementBody.trim(),created_by:user?.id,branch_id:null});if(error)setNotice(error.message);else{setAnnouncementTitle("");setAnnouncementBody("");setShowAnnouncement(false);await load();}setBusy(false);}\n async function createChannel(e:FormEvent){e.preventDefault();if(!isAdmin||!channelName.trim()||selectedMembers.length===0||busy)return;setBusy(true);setNotice("");const {data:{user}}=await db.auth.getUser();const {data:created,error}=await db.from("conversations").insert({name:channelName.trim(),kind:"group",created_by:user?.id}).select("id,name,kind,created_at").single();if(error){setNotice(error.message);setBusy(false);return;}const ids=[...new Set([user?.id,...selectedMembers].filter(Boolean))] as string[];const {error:memberError}=await db.from("conversation_members").insert(ids.map(profile_id=>({conversation_id:created.id,profile_id})));if(memberError){setNotice("Channel was created, but membership setup needs administrator attention: "+memberError.message);}else{setShowCreate(false);setChannelName("");setSelectedMembers([]);await load();setActive(created.id);setTab("group");}setBusy(false);}
 const tabs=[{id:"group" as const,label:"Channels",icon:Hash},{id:"direct" as const,label:"Direct",icon:MessageCircle},{id:"announcement" as const,label:"Announcements",icon:Megaphone}];
 const totalUnread=useMemo(()=>Object.values(unread).reduce((a,b)=>a+b,0),[unread]);
 return <main style={{minHeight:"100vh",background:"#090909",color:"#f3eee4",padding:"24px 16px 50px"}}><div style={{maxWidth:1180,margin:"0 auto"}}>
 <header style={{display:"flex",justifyContent:"space-between",alignItems:"center",borderBottom:"1px solid #302d27",paddingBottom:18,marginBottom:20,gap:12}}><div><Link href="/" style={{color:gold,fontSize:11,letterSpacing:2}}> <ArrowLeft size={13} style={{verticalAlign:"middle"}}/> HEADQUARTERS</Link><div style={{font:"32px Georgia,serif",letterSpacing:2,marginTop:8}}>MESSAGING</div><div style={{fontSize:10,color:muted,letterSpacing:2}}>PRIVATE CONVERSATIONS · MEMBER CHANNELS</div></div><div style={{display:"flex",gap:8,alignItems:"center"}}>{totalUnread>0&&<span style={{fontSize:11,color:gold}}>{totalUnread} unread</span>}<button onClick={()=>void load()} style={quiet}><RefreshCw size={14}/> Refresh</button></div></header>
 {notice&&<div role="status" style={{color:"#e8bd86",fontSize:13,marginBottom:14}}>{notice}</div>}
 <div className="messages-layout" style={{display:"grid",gridTemplateColumns:"minmax(260px,340px) minmax(0,1fr)",gap:16,alignItems:"start"}}>
 <aside className="messages-list" style={{...panel,padding:14}}>
 <div style={{display:"flex",gap:5,marginBottom:14}}>{tabs.map(t=><button key={t.id} onClick={()=>setTab(t.id)} style={{...tabButton,background:tab===t.id?"#9a8053":"#171614",color:tab===t.id?"#111":"#d5cec2"}}><t.icon size={13}/>{t.label}{t.id==="group"&&totalUnread>0?<small style={{background:"#d9bb82",color:"#111",borderRadius:10,padding:"1px 5px"}}>{totalUnread}</small>:null}</button>)}</div>
 {tab!=="announcement"&&<><div style={{display:"flex",alignItems:"center",justifyContent:"space-between"}}><div style={{fontSize:10,color:gold,letterSpacing:2,margin:"10px 0"}}>{tab==="group"?"YOUR PRIVATE CHANNELS":"DIRECT CONVERSATIONS"}</div>{tab==="group"&&isAdmin&&<button onClick={()=>setShowCreate(true)} style={tinyAction}><Plus size={13}/> New channel</button>}</div><input aria-label="Search conversations and members" value={search} onChange={e=>setSearch(e.target.value)} placeholder="Search channels or members…" style={searchStyle}/>
 {loading?<p style={{color:muted,fontSize:13}}>Loading conversations…</p>:visible.length===0?<p style={{color:muted,fontSize:13,lineHeight:1.6}}>{tab==="group"?"No channel memberships are available on this account yet.": "Start a private conversation with an active member below."}</p>:visible.map(c=><button key={c.id} onClick={()=>setActive(c.id)} style={{...conversationButton,borderColor:active===c.id?"#8c754d":"#302d27",background:active===c.id?"#201c15":"transparent"}}><span style={{color:gold}}>{c.kind==="direct"?<MessageCircle size={17}/>:<Hash size={17}/>}</span><span style={{minWidth:0,textAlign:"left",flex:1}}><strong style={{display:"block",fontSize:14,fontWeight:500,overflow:"hidden",textOverflow:"ellipsis",whiteSpace:"nowrap"}}>{title(c)}</strong><small style={{display:"block",color:muted,marginTop:4,overflow:"hidden",textOverflow:"ellipsis",whiteSpace:"nowrap"}}>{previews[c.id]?(names[previews[c.id].sender_id]?.display_name??"Member")+": "+previews[c.id].body:"No messages yet"}</small></span><span style={{display:"grid",justifyItems:"end",gap:5}}><small style={{color:muted,fontSize:9}}>{previews[c.id]?new Date(previews[c.id].created_at).toLocaleDateString():""}</small>{(unread[c.id]??0)>0&&<b style={{background:"#c9a96c",color:"#111",fontSize:10,minWidth:19,textAlign:"center",borderRadius:12,padding:"3px 5px"}}>{unread[c.id]}</b>}</span></button>)}
 <div style={{borderTop:"1px solid #302d27",marginTop:15,paddingTop:13}}><div style={{fontSize:10,color:gold,letterSpacing:2,marginBottom:9}}>START A DIRECT MESSAGE</div><div style={{maxHeight:260,overflowY:"auto"}}>{matchingPeople.length===0?<p style={{fontSize:11,color:muted}}>No matching active members.</p>:matchingPeople.map(p=><button key={p.id} onClick={()=>void openDirect(p)} disabled={busy} style={personButton}><span style={avatar}>{p.display_name.slice(0,1).toUpperCase()}</span><span style={{textAlign:"left",minWidth:0}}><strong style={{display:"block",fontSize:12,fontWeight:500}}>{p.display_name}</strong><small style={{color:muted,fontSize:10}}>{p.agent_number??"Active member"}</small></span><Plus size={14} style={{marginLeft:"auto",color:gold}}/></button>)}</div></div></>}
 {tab==="announcement"&&<><div style={{display:"flex",alignItems:"center",justifyContent:"space-between"}}><div style={{fontSize:10,color:gold,letterSpacing:2,margin:"10px 0"}}>OFFICIAL NOTICES</div>{isAdmin&&<button onClick={()=>setShowAnnouncement(v=>!v)} style={tinyAction}><Plus size={13}/> Publish</button>}</div>{showAnnouncement&&isAdmin&&<form onSubmit={publishAnnouncement} style={{border:"1px solid #66563a",borderRadius:7,padding:11,marginBottom:12}}><input required maxLength={120} value={announcementTitle} onChange={e=>setAnnouncementTitle(e.target.value)} placeholder="Announcement title" style={searchStyle}/><textarea required maxLength={10000} rows={4} value={announcementBody} onChange={e=>setAnnouncementBody(e.target.value)} placeholder="Write the official notice…" style={{...searchStyle,resize:"vertical",lineHeight:1.5}}/><div style={{display:"flex",justifyContent:"flex-end",gap:8}}><button type="button" onClick={()=>setShowAnnouncement(false)} style={quiet}>Cancel</button><button disabled={busy||!announcementTitle.trim()||!announcementBody.trim()} style={sendButton}>Publish notice</button></div></form>}{announcements.length===0?<p style={{fontSize:13,color:muted}}>No announcements are available to your account yet.</p>:announcements.map(a=><article key={a.id} style={{border:"1px solid #302d27",borderRadius:7,padding:12,marginBottom:8,background:"#12110f"}}><strong style={{font:"17px Georgia,serif",color:"#e7d6b4"}}>{a.title}</strong><div style={{fontSize:10,color:muted,margin:"5px 0 8px"}}>{new Date(a.created_at).toLocaleString()}</div><p style={{fontSize:12,lineHeight:1.65,whiteSpace:"pre-wrap",margin:0}}>{a.body}</p></article>)}</>}</aside>
 <section className="messages-thread" style={{...panel,minHeight:600,display:"flex",flexDirection:"column",overflow:"hidden"}}>
 {current?<><div style={{padding:"16px 18px",borderBottom:"1px solid #302d27"}}><div style={{font:"23px Georgia,serif"}}>{title(current)}</div><div style={{fontSize:10,color:muted,letterSpacing:1,marginTop:5}}>{current.kind==="direct"?"PRIVATE DIRECT MESSAGE":"PRIVATE CHANNEL"} · {(members[current.id]??[]).length} MEMBERS</div></div>
 <div style={{flex:1,minHeight:390,maxHeight:560,overflowY:"auto",padding:18,display:"flex",flexDirection:"column",gap:12}}>{messages.length===0?<div style={{color:muted,fontSize:13,textAlign:"center",margin:"auto"}}>This conversation is ready. Send the first message.</div>:messages.map(m=><article key={m.id} style={{maxWidth:"82%",alignSelf:m.sender_id===me?.id?"flex-end":"flex-start",background:m.sender_id===me?.id?"#292216":"#191817",border:"1px solid #393329",borderRadius:9,padding:"10px 12px"}}><div style={{fontSize:10,color:gold,marginBottom:5}}>{names[m.sender_id]?.display_name??"HOS Agent"} · {new Date(m.created_at).toLocaleString()}</div><div style={{fontSize:13,lineHeight:1.65,whiteSpace:"pre-wrap",overflowWrap:"anywhere"}}>{m.body}</div></article>)}</div>
 <form onSubmit={send} style={{display:"flex",gap:8,padding:14,borderTop:"1px solid #302d27"}}><textarea value={draft} onChange={e=>setDraft(e.target.value)} maxLength={10000} rows={2} placeholder="Write a message…" style={{flex:1,resize:"vertical",background:"#090909",border:"1px solid #484034",borderRadius:7,padding:12,color:"#f3eee4",font:"13px/1.5 Arial"}}/><button disabled={busy||!draft.trim()} style={sendButton}><Send size={16}/><span>Send</span></button></form></>:<div style={{margin:"auto",textAlign:"center",padding:30,color:muted}}><Users size={30} style={{color:gold,marginBottom:12}}/><div style={{font:"24px Georgia,serif",color:"#e9dfcf"}}>Agency Communications</div><p style={{fontSize:13,lineHeight:1.7,maxWidth:350}}>Choose a channel or direct conversation. Private messages are visible only to conversation members and authorized administrators.</p></div>}
 </section></div>
 <p style={{textAlign:"center",color:"#777168",fontSize:10,marginTop:18,letterSpacing:1}}>HOS CENTRAL · SECURE MEMBER COMMUNICATIONS</p>
 </div>
 {showCreate&&<div role="dialog" aria-modal="true" aria-label="Create private channel" style={modalBackdrop}><form onSubmit={createChannel} style={modalCard}><div style={{display:"flex",justifyContent:"space-between",alignItems:"center"}}><h2 style={{font:"24px Georgia,serif",fontWeight:400,color:"#e5d0a7",margin:0}}>Create a private channel</h2><button type="button" onClick={()=>setShowCreate(false)} style={closeButton}><X size={18}/></button></div><p style={{fontSize:12,color:muted,lineHeight:1.6}}>Only selected members and authorized administrators can access this channel.</p><label style={fieldLabel}>CHANNEL NAME</label><input required maxLength={70} value={channelName} onChange={e=>setChannelName(e.target.value)} placeholder="e.g. Operations Team" style={searchStyle}/><label style={fieldLabel}>ADD ACTIVE MEMBERS (YOU WILL BE INCLUDED)</label><input value={memberSearch} onChange={e=>setMemberSearch(e.target.value)} placeholder="Find a member…" style={searchStyle}/><div style={{maxHeight:220,overflowY:"auto",border:"1px solid #302d27",borderRadius:7,padding:6}}>{filteredDirectory.map(p=><label key={p.id} style={memberChoice}><input type="checkbox" checked={selectedMembers.includes(p.id)} onChange={e=>setSelectedMembers(current=>e.target.checked?[...current,p.id]:current.filter(id=>id!==p.id))}/><span>{p.display_name}</span><small style={{marginLeft:"auto",color:muted}}>{p.agent_number??""}</small></label>)}</div><div style={{display:"flex",justifyContent:"space-between",alignItems:"center",marginTop:15}}><small style={{color:muted}}>{selectedMembers.length} members selected + you</small><button disabled={busy||!channelName.trim()||selectedMembers.length===0} style={sendButton}>Create channel</button></div></form></div>}
 </main>;
}
const searchStyle:React.CSSProperties={width:"100%",background:"#090909",border:"1px solid #39352e",borderRadius:6,padding:"10px 11px",color:"#f3eee4",font:"12px Arial",outline:"none",marginBottom:12};
const quiet:React.CSSProperties={display:"flex",alignItems:"center",gap:7,border:"1px solid #484034",borderRadius:6,padding:"8px 11px",background:"transparent",color:"#d8bb83",cursor:"pointer"};
const tabButton:React.CSSProperties={display:"flex",alignItems:"center",justifyContent:"center",gap:5,flex:1,border:0,borderRadius:5,padding:"9px 5px",fontSize:10,cursor:"pointer"};
const conversationButton:React.CSSProperties={width:"100%",display:"flex",alignItems:"center",gap:11,border:"1px solid",borderRadius:7,padding:10,marginBottom:6,color:"#eee8dd",cursor:"pointer"};
const personButton:React.CSSProperties={width:"100%",display:"flex",alignItems:"center",gap:9,border:0,borderBottom:"1px solid #24221e",padding:"8px 3px",background:"transparent",color:"#eee8dd",cursor:"pointer"};
const avatar:React.CSSProperties={width:28,height:28,borderRadius:"50%",display:"grid",placeItems:"center",background:"#302719",color:"#e0c58c",font:"16px Georgia,serif"};
const sendButton:React.CSSProperties={display:"flex",alignItems:"center",gap:7,background:"linear-gradient(90deg,#8d7448,#c4a66d)",border:0,borderRadius:6,padding:"0 15px",fontWeight:700,cursor:"pointer",color:"#111"};
const tinyAction:React.CSSProperties={display:"flex",alignItems:"center",gap:4,border:"1px solid #5b4a30",background:"#17140f",color:"#dfc58c",borderRadius:5,padding:"5px 7px",fontSize:10,cursor:"pointer"};
const modalBackdrop:React.CSSProperties={position:"fixed",inset:0,zIndex:20,background:"rgba(0,0,0,.78)",display:"grid",placeItems:"center",padding:16};
const modalCard:React.CSSProperties={width:"min(520px,100%)",maxHeight:"90vh",overflowY:"auto",background:"#11100e",border:"1px solid #66563a",borderRadius:10,padding:20,boxShadow:"0 20px 80px #000"};
const closeButton:React.CSSProperties={border:0,background:"transparent",color:"#d8bb83",cursor:"pointer"};
const fieldLabel:React.CSSProperties={display:"block",fontSize:10,letterSpacing:1.5,color:"#d8bb83",margin:"12px 0 7px"};
const memberChoice:React.CSSProperties={display:"flex",alignItems:"center",gap:9,padding:"8px",borderBottom:"1px solid #24221e",fontSize:12,color:"#eee8dd"};
