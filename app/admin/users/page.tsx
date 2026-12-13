"use client";

import { FormEvent, useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { ArrowLeft, RefreshCw, Save, Search, ShieldCheck } from "lucide-react";
import { getSupabase } from "@/lib/supabase";

type Member = {
  id: string;
  display_name: string;
  agent_number: string | null;
  role: string;
  status: string;
  branch_id: string | null;
  section: string | null;
  account_manager_id: string | null;
};
type Branch = { id: string; name: string };

const roles = ["Agent", "Account Manager", "Group Moderator", "Administrator", "Super Administrator"];
const statuses = ["Active", "Pending", "Suspended", "Archived"];

export default function UserManagementPage() {
  const [members, setMembers] = useState<Member[]>([]);
  const [branches, setBranches] = useState<Branch[]>([]);
  const [meRole, setMeRole] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState("");
  const [search, setSearch] = useState("");
  const [selected, setSelected] = useState<Member | null>(null);
  const [name, setName] = useState("");
  const [role, setRole] = useState("Agent");
  const [status, setStatus] = useState("Pending");
  const [branch, setBranch] = useState("");
  const [section, setSection] = useState("");
  const [manager, setManager] = useState("");
  const isAdmin = meRole === "Administrator" || meRole === "Super Administrator";
  const isSuper = meRole === "Super Administrator";

  const load = useCallback(async () => {
    setLoading(true);
    setNotice("");
    const db = getSupabase();
    const { data: { user } } = await db.auth.getUser();
    if (!user) {
      window.location.href = "/login";
      return;
    }
    const { data: me, error: meError } = await db.from("profiles").select("role,status").eq("id", user.id).maybeSingle();
    if (meError || !me || me.status !== "Active" || !["Administrator", "Super Administrator"].includes(me.role)) {
      setNotice("Active administrator access is required.");
      setLoading(false);
      return;
    }
    setMeRole(me.role);
    const [p, b] = await Promise.all([
      db.from("profiles").select("id,display_name,agent_number,role,status,branch_id,section,account_manager_id").order("display_name"),
      db.from("branches").select("id,name").order("name")
    ]);
    if (p.error) setNotice(p.error.message);
    else setMembers((p.data ?? []) as Member[]);
    if (b.error) setNotice(b.error.message);
    else setBranches((b.data ?? []) as Branch[]);
    setLoading(false);
  }, []);

  useEffect(() => { void load(); }, [load]);

  function edit(member: Member) {
    setSelected(member);
    setName(member.display_name);
    setRole(member.role);
    setStatus(member.status);
    setBranch(member.branch_id ?? "");
    setSection(member.section ?? "");
    setManager(member.account_manager_id ?? "");
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selected || !isAdmin) return;
    if (!name.trim()) { setNotice("A display name is required."); return; }
    if (role !== selected.role && !isSuper) { setNotice("Only a Super Administrator can change roles."); return; }
    const { data: { user } } = await getSupabase().auth.getUser();
    if (selected.id === user?.id && status !== "Active") { setNotice("You cannot change your own account status here."); return; }
    setSaving(true);
    setNotice("");
    const { error } = await getSupabase().from("profiles").update({
      display_name: name.trim(), role, status, branch_id: branch || null,
      section: section.trim() || null, account_manager_id: manager || null
    }).eq("id", selected.id);
    if (error) setNotice(error.message);
    else { setNotice("Member record updated."); setSelected(null); await load(); }
    setSaving(false);
  }

  const filtered = members.filter(member =>
    [member.display_name, member.agent_number ?? "", member.role, member.status,
      branches.find(item => item.id === member.branch_id)?.name ?? ""]
      .join(" ").toLowerCase().includes(search.toLowerCase())
  );

  return (
    <main style={{ minHeight: "100vh", background: "#090909", color: "#f2ede3", padding: "25px 16px 60px" }}>
      <div style={{ maxWidth: 1120, margin: "0 auto" }}>
        <header style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12, borderBottom: "1px solid #302d27", paddingBottom: 18, marginBottom: 24 }}>
          <div>
            <Link href="/" style={{ color: "#d8bb83", fontSize: 11, letterSpacing: 2 }}><ArrowLeft size={13} style={{ verticalAlign: "middle" }} /> HEADQUARTERS</Link>
            <h1 style={{ font: "34px Georgia,serif", fontWeight: 400, letterSpacing: 2, margin: "10px 0 3px" }}>USER MANAGEMENT</h1>
            <div style={{ fontSize: 10, color: "#aaa398", letterSpacing: 2 }}>ADMINISTRATION · MEMBER RECORDS</div>
          </div>
          <button onClick={() => void load()} style={action}><RefreshCw size={14} /> Refresh</button>
        </header>

        {notice && <p role="status" style={{ color: "#dfbd82", fontSize: 13, marginBottom: 15 }}>{notice}</p>}
        {isAdmin && <>
          <section style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(170px,1fr))", gap: 10, marginBottom: 18 }}>
            <Stat label="Total accounts" value={members.length} />
            <Stat label="Active members" value={members.filter(item => item.status === "Active").length} />
            <Stat label="Pending / inactive" value={members.filter(item => item.status !== "Active").length} />
            <Stat label="Branches" value={branches.length} />
          </section>

          <section style={panel}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10, flexWrap: "wrap", marginBottom: 14 }}>
              <div><div style={eyebrow}>HOS CENTRAL DIRECTORY</div><h2 style={title}>Member accounts</h2></div>
              <div style={{ display: "flex", alignItems: "center", gap: 8, color: "#cdb47f", fontSize: 11 }}><ShieldCheck size={16} /> {meRole}</div>
            </div>
            <div style={{ position: "relative", marginBottom: 13 }}>
              <Search size={15} style={{ position: "absolute", left: 11, top: 12, color: "#aaa398" }} />
              <input value={search} onChange={event => setSearch(event.target.value)} placeholder="Search by name, agent number, role, status or branch…" style={{ ...field, paddingLeft: 35 }} />
            </div>
            {loading ? <p style={muted}>Loading member accounts…</p> : filtered.length === 0 ? <p style={muted}>No matching accounts.</p> :
              <div style={{ overflowX: "auto" }}>
                <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 12, minWidth: 680 }}>
                  <thead><tr>{["MEMBER", "AGENT ID", "BRANCH", "ROLE", "STATUS", ""].map(label => <th key={label} style={th}>{label}</th>)}</tr></thead>
                  <tbody>{filtered.map(member => <tr key={member.id}>
                    <td style={td}><strong style={{ fontWeight: 500 }}>{member.display_name}</strong><div style={{ fontSize: 10, color: "#898378", marginTop: 3 }}>{member.section ?? "Section unassigned"}</div></td>
                    <td style={td}>{member.agent_number ?? "Pending"}</td>
                    <td style={td}>{branches.find(item => item.id === member.branch_id)?.name ?? "Unassigned"}</td>
                    <td style={td}>{member.role}</td>
                    <td style={td}><span style={{ color: member.status === "Active" ? "#b9c99b" : "#d8ad82" }}>{member.status}</span></td>
                    <td style={td}><button onClick={() => edit(member)} style={smallAction}>Manage</button></td>
                  </tr>)}</tbody>
                </table>
              </div>}
          </section>

          <section style={{ ...panel, marginTop: 14 }}>
            <div style={eyebrow}>ACCOUNT PROVISIONING</div>
            <h2 style={title}>New member invitations</h2>
            <p style={muted}>Invitation delivery is not enabled yet. It requires a protected server-side Auth service; secret keys must never be exposed in this browser.</p>
          </section>
        </>}

        {selected && <div role="dialog" aria-modal="true" aria-label="Manage member account" style={backdrop}>
          <form onSubmit={save} style={modal}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <div><div style={eyebrow}>MEMBER RECORD</div><h2 style={title}>Manage account</h2></div>
              <button type="button" onClick={() => setSelected(null)} style={smallAction}>Close</button>
            </div>
            <div style={muted}>{selected.agent_number ?? "Agent number pending"} · {selected.id}</div>
            <label style={label}>DISPLAY NAME<input value={name} onChange={event => setName(event.target.value)} maxLength={80} required style={field} /></label>
            <label style={label}>ROLE<select value={role} disabled={!isSuper} onChange={event => setRole(event.target.value)} style={field}>{roles.map(item => <option key={item}>{item}</option>)}</select></label>
            <label style={label}>ACCOUNT STATUS<select value={status} onChange={event => setStatus(event.target.value)} style={field}>{statuses.map(item => <option key={item}>{item}</option>)}</select></label>
            <label style={label}>BRANCH<select value={branch} onChange={event => setBranch(event.target.value)} style={field}><option value="">Unassigned</option>{branches.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label>
            <label style={label}>SECTION<input value={section} onChange={event => setSection(event.target.value)} maxLength={40} placeholder="e.g. Section A" style={field} /></label>
            <label style={label}>ACCOUNT MANAGER<select value={manager} onChange={event => setManager(event.target.value)} style={field}><option value="">None</option>{members.filter(item => item.id !== selected.id && item.status === "Active").map(item => <option key={item.id} value={item.id}>{item.display_name} · {item.role}</option>)}</select></label>
            <p style={{ ...muted, fontSize: 11 }}>Role changes are restricted by the database to Super Administrators.</p>
            <div style={{ display: "flex", justifyContent: "flex-end", gap: 8, marginTop: 16 }}>
              <button type="button" onClick={() => setSelected(null)} style={action}>Cancel</button>
              <button disabled={saving} style={primary}><Save size={14} />{saving ? "Saving…" : "Save changes"}</button>
            </div>
          </form>
        </div>}
        <footer style={{ textAlign: "center", fontSize: 10, color: "#777168", letterSpacing: 1, marginTop: 28 }}>ADOLESTAR · HOS CENTRAL ADMINISTRATION</footer>
      </div>
    </main>
  );
}

function Stat({ label, value }: { label: string; value: number }) {
  return <div style={{ border: "1px solid #393329", background: "#141310", borderRadius: 8, padding: 15 }}><div style={{ font: "27px Georgia,serif", color: "#e3c990" }}>{value}</div><div style={{ fontSize: 10, color: "#aaa398", letterSpacing: 1, marginTop: 5 }}>{label.toUpperCase()}</div></div>;
}

const panel: React.CSSProperties = { border: "1px solid #393329", background: "#12110f", borderRadius: 10, padding: 20 };
const eyebrow: React.CSSProperties = { fontSize: 10, letterSpacing: 2, color: "#d8bb83" };
const title: React.CSSProperties = { font: "24px Georgia,serif", fontWeight: 400, margin: "8px 0 14px" };
const muted: React.CSSProperties = { fontSize: 12, lineHeight: 1.7, color: "#aaa398" };
const field: React.CSSProperties = { display: "block", width: "100%", boxSizing: "border-box", marginTop: 7, padding: 11, border: "1px solid #484034", borderRadius: 6, background: "#090909", color: "#f3eee4", font: "12px Arial" };
const label: React.CSSProperties = { display: "block", fontSize: 10, color: "#d8bb83", letterSpacing: 1, marginTop: 13 };
const th: React.CSSProperties = { textAlign: "left", fontSize: 9, letterSpacing: 1, color: "#a99b7d", padding: "10px 9px", borderBottom: "1px solid #393329" };
const td: React.CSSProperties = { padding: "12px 9px", borderBottom: "1px solid #28251f", verticalAlign: "middle" };
const action: React.CSSProperties = { display: "inline-flex", alignItems: "center", gap: 7, padding: "9px 12px", border: "1px solid #51452f", borderRadius: 6, background: "#17140f", color: "#d8bb83", cursor: "pointer", fontSize: 11 };
const smallAction: React.CSSProperties = { ...action, padding: "6px 9px" };
const primary: React.CSSProperties = { ...action, background: "linear-gradient(90deg,#8d7448,#c4a66d)", color: "#111", border: 0, fontWeight: 700 };
const backdrop: React.CSSProperties = { position: "fixed", inset: 0, zIndex: 30, background: "rgba(0,0,0,.8)", display: "grid", placeItems: "center", padding: 14 };
const modal: React.CSSProperties = { width: "min(540px,100%)", maxHeight: "92vh", overflowY: "auto", background: "#11100e", border: "1px solid #66563a", borderRadius: 10, padding: 20, boxShadow: "0 20px 80px #000" };
