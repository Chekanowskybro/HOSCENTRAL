"use client";
import { ChangeEvent,FormEvent,useCallback,useEffect,useState } from "react";
import { getSupabase } from "@/lib/supabase";
type Story={id:string;uploader_id:string;media_path:string;file_name:string;mime_type:string;caption:string|null;created_at:string;expires_at:string;display_name:string;agent_number:string|null;url:string};
type Profile={id:string;display_name:string;agent_number:string|null;branch_id:string|null;status:string};
const MAX_BYTES=50*1024*1024;
const ALLOWED=["image/jpeg","image/png","image/webp","image/gif","video/mp4","video/quicktime"];
const panel={border:"1px solid #302d27",background:"linear-gradient(145deg,#151412,#0e0e0d)",borderRadius:10,padding:16} as const;
export default function StoriesAndUploads(){
 const [me,setMe]=useState<Profile|null>(null),[stories,setStories]=useState<Story[]>([]),[busy,setBusy]=useState(false),[loading,setLoading]=useState(true),[notice,setNotice]=useState(""),[file,setFile]=useState<File|null>(null),[caption,setCaption]=useState(""),[kind,setKind]=useState<"story"|"snap">("story"),[preview,setPreview]=useState(""),[viewer,setViewer]=useState<Story|null>(null);
 const [db]=useState(()=>getSupabase());
 const load=useCallback(async()=>{const {data:{user}}=await db.auth.getUser();if(!user){window.location.href="/login";return;}const {data:profile,error:profileError}=await db.from("profiles").select("id,display_name,agent_number,branch_id,status").eq("id",user.id).maybeSingle();if(profileError||!profile||profile.status!=="Active"){setNotice(profileError?.message??"Active member access is required.");setLoading(false);return;}setMe(profile as Profile);
 const {data,error}=await db.from("stories").select("id,uploader_id,media_path,file_name,mime_type,caption,created_at,expires_at").eq("moderation_status","visible").gt("expires_at",new Date().toISOString()).order("created_at",{ascending:false}).limit(40);
 if(error){setNotice(error.message);setLoading(false);return;}
 const rows=data??[];const ids=[...new Set(rows.map(x=>x.uploader_id))];let profiles:Record<string,{display_name:string;agent_number:string|null}>={};if(ids.length){const {data:p}=await db.from("profiles").select("id,display_name,agent_number").in("id",ids);(p??[]).forEach(x=>profiles[x.id]=x);}
 const signed=await Promise.all(rows.map(async x=>{const {data:signedData}=await db.storage.from("hos-media").createSignedUrl(x.media_path,3600);return {...x,display_name:profiles[x.uploader_id]?.display_name??"HOS Agent",agent_number:profiles[x.uploader_id]?.agent_number??null,url:signedData?.signedUrl??""} as Story;}));
 setStories(signed.filter(x=>x.url));setLoading(false);
 },[db]);
 useEffect(()=>{void load();},[load]);
 function chooseFile(e:ChangeEvent<HTMLInputElement>){const selected=e.target.files?.[0]??null;setNotice("");if(!selected){setFile(null);setPreview("");return;}if(!ALLOWED.includes(selected.type)){setNotice("Choose a JPG, PNG, WebP, GIF, MP4, or MOV file.");e.target.value="";return;}if(selected.size>MAX_BYTES){setNotice("This file is larger than the 50 MB upload limit.");e.target.value="";return;}setFile(selected);setPreview(URL.createObjectURL(selected));}
 async function publish(e:FormEvent<HTMLFormElement>){e.preventDefault();if(!file||!me)return;setBusy(true);setNotice("");const {data:{user}}=await db.auth.getUser();if(!user){window.location.href="/login";return;}
 const safeName=file.name.replace(/[^a-zA-Z0-9._-]/g,"-");const path=user.id+"/"+(kind==="story"?"stories":"snaps")+"/"+crypto.randomUUID()+"-"+safeName;
 const uploaded=await db.storage.from("hos-media").upload(path,file,{contentType:file.type,upsert:false});
 if(uploaded.error){setNotice(uploaded.error.message);setBusy(false);return;}
 const media=await db.from("media_items").insert({uploader_id:user.id,conversation_id:null,storage_path:path,file_name:file.name,mime_type:file.type,size_bytes:file.size});
 if(media.error){setNotice("The file uploaded, but its media record could not be saved: "+media.error.message);setBusy(false);return;}
 const record=kind==="story"?await db.from("stories").insert({uploader_id:user.id,media_path:path,file_name:file.name,mime_type:file.type,caption:caption.trim()||null}):await db.from("snaps").insert({uploader_id:user.id,branch_id:me.branch_id,media_path:path,file_name:file.name,mime_type:file.type,caption:caption.trim()||null});
 if(record.error){setNotice("The upload is stored, but the post could not be published: "+record.error.message);setBusy(false);return;}
 setFile(null);setCaption("");setPreview("");const input=document.getElementById("hos-media-file") as HTMLInputElement|null;if(input)input.value="";setNotice(kind==="story"?"Your Story is live for 24 hours.":"Your Snap has been published.");await load();setBusy(false);
 }
 const remaining=(expires:string)=>{const ms=new Date(expires).getTime()-Date.now();const h=Math.max(0,Math.floor(ms/3600000));return h+"h left";};
 return <section style={{...panel,marginBottom:18}}>
 <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",gap:12,flexWrap:"wrap"}}><div><div style={{fontSize:10,letterSpacing:3,color:"#d8bb83"}}>MOMENTS / VISUAL NETWORK</div><h2 style={{fontFamily:"Georgia,serif",fontWeight:400,fontSize:22,margin:"7px 0 0"}}>Stories & Snaps</h2></div><button type="button" onClick={()=>void load()} style={quiet}>Refresh</button></div>
 <div style={{display:"flex",gap:12,overflowX:"auto",padding:"17px 2px 8px"}}>
 <button type="button" onClick={()=>{setKind("story");document.getElementById("story-upload")?.scrollIntoView({behavior:"smooth",block:"center"});}} style={{...storyTile,borderStyle:"dashed"}}><span style={{fontSize:30,color:"#d8bb83"}}>＋</span><small>ADD STORY</small></button>
 {loading?<span style={{color:"#aaa398",fontSize:12,padding:18}}>Loading Stories…</span>:stories.map(s=><button type="button" key={s.id} onClick={()=>setViewer(s)} style={storyTile}><span style={{fontFamily:"Georgia,serif",fontSize:25,color:"#e0c58c"}}>{s.display_name.slice(0,1)}</span><small>{s.display_name}</small><em>{remaining(s.expires_at)}</em></button>)}
 {!loading&&stories.length===0&&<span style={{color:"#aaa398",fontSize:12,padding:18}}>No active Stories yet. Start the first one.</span>}
 </div>
 <form id="story-upload" onSubmit={publish} style={{borderTop:"1px solid #302d27",paddingTop:16,marginTop:10,display:"grid",gap:12}}>
 <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",gap:10,flexWrap:"wrap"}}><strong style={{fontFamily:"Georgia,serif",fontWeight:400,fontSize:18}}>Share visual media</strong><div style={{display:"flex",gap:6}}><button type="button" onClick={()=>setKind("story")} style={kind==="story"?activeTab:tab}>24-hour Story</button><button type="button" disabled={!me?.branch_id} onClick={()=>setKind("snap")} style={!me?.branch_id?{...tab,opacity:.35,cursor:"not-allowed"}:kind==="snap"?activeTab:tab}>Permanent Snap</button></div></div>
 <label style={{display:"grid",gap:7,fontSize:12,color:"#d9cfbd"}}>Photo or video<input id="hos-media-file" type="file" accept="image/jpeg,image/png,image/webp,image/gif,video/mp4,video/quicktime" onChange={chooseFile} style={{fontSize:12,color:"#aaa398"}}/></label>
 {preview&&file&&<div style={{maxWidth:320,border:"1px solid #494133",borderRadius:8,overflow:"hidden",background:"#080808"}}>{file.type.startsWith("video/")?<video src={preview} controls style={{width:"100%",maxHeight:260}}/>:<img src={preview} alt="Selected upload preview" style={{width:"100%",maxHeight:260,objectFit:"contain"}}/>}</div>}
 <textarea value={caption} onChange={e=>setCaption(e.target.value)} maxLength={500} rows={2} placeholder="Add a caption (optional)…" style={{width:"100%",resize:"vertical",padding:12,border:"1px solid #484034",borderRadius:7,background:"#090909",color:"#f3eee4",font:"13px Arial"}}/>
 <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",gap:10,flexWrap:"wrap"}}><small style={{color:"#8f887e"}}>JPG, PNG, WebP, GIF, MP4 or MOV · up to 50 MB. {kind==="story"?"Stories expire after 24 hours.":me?.branch_id?"Snaps stay on the Agency media feed.":"A branch assignment is required to publish a Snap."}</small><button disabled={busy||!file} style={primary}>{busy?"Uploading…":kind==="story"?"Publish Story":"Publish Snap"}</button></div>
 </form>
 {notice&&<p role="status" style={{fontSize:12,color:"#e7c58c",margin:"10px 0 0"}}>{notice}</p>}
 {viewer&&<div role="dialog" aria-modal="true" onClick={()=>setViewer(null)} style={{position:"fixed",inset:0,zIndex:50,background:"#000e",display:"grid",placeItems:"center",padding:18}}><div onClick={e=>e.stopPropagation()} style={{width:"min(520px,100%)",maxHeight:"90vh",overflow:"auto",border:"1px solid #6b5736",borderRadius:12,background:"#100f0d",padding:14}}><div style={{display:"flex",justifyContent:"space-between",alignItems:"center",marginBottom:12}}><div><strong>{viewer.display_name}</strong><div style={{fontSize:10,color:"#aaa398"}}>{viewer.agent_number??"HOS MEMBER"} · {remaining(viewer.expires_at)}</div></div><button onClick={()=>setViewer(null)} style={quiet}>Close</button></div>{viewer.mime_type.startsWith("video/")?<video src={viewer.url} controls autoPlay style={{width:"100%",maxHeight:"68vh",borderRadius:7}}/>:<img src={viewer.url} alt={viewer.caption??"Member Story"} style={{width:"100%",maxHeight:"68vh",objectFit:"contain",borderRadius:7}}/>}{viewer.caption&&<p style={{color:"#eee8dd",lineHeight:1.6}}>{viewer.caption}</p>}</div></div>}
 </section>
}
const quiet={padding:"7px 10px",border:"1px solid #484034",borderRadius:6,background:"transparent",color:"#d8bb83",cursor:"pointer"} as const;
const primary={padding:"10px 16px",border:0,borderRadius:6,background:"linear-gradient(90deg,#8d7448,#c4a66d)",color:"#111",fontWeight:700,cursor:"pointer"} as const;
const storyTile={flex:"0 0 88px",height:112,border:"1px solid #756343",borderRadius:9,background:"linear-gradient(145deg,#302719,#11100e)",display:"flex",flexDirection:"column" as const,alignItems:"center",justifyContent:"center",gap:6,color:"#eee8dd",cursor:"pointer",padding:8};
const tab={padding:"7px 10px",border:"1px solid #484034",borderRadius:6,background:"transparent",color:"#aaa398",fontSize:11,cursor:"pointer"} as const;
const activeTab={...tab,background:"linear-gradient(90deg,#8d7448,#c4a66d)",color:"#111",borderColor:"#c4a66d"} as const;
