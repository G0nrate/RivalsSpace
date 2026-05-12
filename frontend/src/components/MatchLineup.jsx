  import { useMutation, useQueryClient } from "@tanstack/react-query";
import api from "../services/api";
import { useAuthStore } from "../store/auth.store";
import { refreshSessionUser } from "../services/refreshSessionUser";

const FORMATIONS = {
  FIVE_A_SIDE: [
    { role: "GK", count: 1 },
    { role: "DEF", count: 2 },
    { role: "MID", count: 1 },
    { role: "FWD", count: 1 },
  ],
  SIX_A_SIDE: [
    { role: "GK", count: 1 },
    { role: "DEF", count: 2 },
    { role: "MID", count: 2 },
    { role: "FWD", count: 1 },
  ],
  SEVEN_A_SIDE: [
    { role: "GK", count: 1 },
    { role: "DEF", count: 2 },
    { role: "MID", count: 3 },
    { role: "FWD", count: 1 },
  ],
  ELEVEN_A_SIDE: [
    { role: "GK", count: 1 },
    { role: "DEF", count: 4 },
    { role: "MID", count: 3 },
    { role: "FWD", count: 3 },
  ],
};

const RS = {
  GK:  { bg: "#f59e0b", border: "#d97706", text: "#000", glow: "rgba(245,158,11,0.5)" },
  DEF: { bg: "#3b82f6", border: "#2563eb", text: "#fff", glow: "rgba(59,130,246,0.5)" },
  MID: { bg: "#22c55e", border: "#16a34a", text: "#fff", glow: "rgba(34,197,94,0.5)" },
  FWD: { bg: "#ef4444", border: "#dc2626", text: "#fff", glow: "rgba(239,68,68,0.5)" },
};

const MAX = { FIVE_A_SIDE: 10, SIX_A_SIDE: 12, SEVEN_A_SIDE: 14, ELEVEN_A_SIDE: 22 };

function Circle({ p, role, size, isMe, empty, canClick, onClick }) {
  const rs = RS[role] || RS.MID;
  return (
    <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 5 }}>
      <div
        onClick={canClick ? onClick : undefined}
        style={{
          width: size, height: size, borderRadius: "50%",
          border: `3px solid ${empty ? (canClick ? rs.border : "var(--border-default)") : isMe ? "var(--on-primary)" : rs.border}`,
          background: empty ? (canClick ? rs.bg + "25" : "var(--surface-inset)") : rs.bg,
          display: "flex", alignItems: "center", justifyContent: "center",
          cursor: canClick ? "pointer" : "default",
          overflow: "hidden",
          transition: "transform 0.15s",
          boxShadow: empty
            ? (canClick ? `0 0 14px ${rs.glow}` : "none")
            : isMe ? `0 0 0 3px var(--on-primary),0 0 0 5px ${rs.border},0 0 18px ${rs.glow}` : `0 2px 10px ${rs.glow}`,
        }}
        onMouseEnter={e => { if (canClick) e.currentTarget.style.transform = "scale(1.12)"; }}
        onMouseLeave={e => { e.currentTarget.style.transform = "scale(1)"; }}
      >
        {empty ? (
          <span style={{ color: canClick ? rs.border : "var(--text-dim)", fontSize: size * 0.42, fontWeight: 700 }}>+</span>
        ) : p?.user?.avatarUrl ? (
          <img src={p.user.avatarUrl} alt="" style={{ width: "100%", height: "100%", objectFit: "cover" }} />
        ) : (
          <span style={{ color: rs.text, fontSize: size * 0.34, fontWeight: 800 }}>
            {(p?.user?.nickname || "?")[0].toUpperCase()}
          </span>
        )}
      </div>
      <span style={{ fontSize: 11, color: empty ? "var(--text-dim)" : isMe ? "var(--on-primary)" : "var(--muted)", fontWeight: isMe ? 700 : 400, maxWidth: size + 16, textAlign: "center", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
        {empty ? "\u00A0" : (p?.user?.nickname || "?")}
      </span>
    </div>
  );
}

function Row({ row, t1, t2, canJoin, uid, onJoin, onLeave, isOpen }) {
  const rs = RS[row.role];
  const s1 = Array.from({ length: row.count }, (_, i) => t1[i] || null);
  const s2 = Array.from({ length: row.count }, (_, i) => t2[i] || null);
  return (
    <div style={{ display: "flex", alignItems: "center", width: "100%", padding: "6px 0" }}>
      <div style={{ flex: 1, display: "flex", justifyContent: "center", gap: 12 }}>
        {s1.map((p, i) => {
          const isMe = p?.userId === uid;
          const empty = !p;
          return (
            <Circle key={i} p={p} role={row.role} size={52} isMe={isMe} empty={empty}
              canClick={(empty && canJoin && isOpen) || (isMe && isOpen)}
              onClick={() => { if (empty && canJoin && isOpen) onJoin(row.role, "1"); else if (isMe && isOpen) onLeave(); }}
            />
          );
        })}
      </div>
      <div style={{ width: 68, textAlign: "center", flexShrink: 0 }}>
        <span style={{ display: "inline-block", background: rs.bg + "20", border: `1px solid ${rs.border}55`, borderRadius: 6, padding: "3px 8px", color: rs.border, fontSize: 10, fontWeight: 700, letterSpacing: 1 }}>
          {row.role}
        </span>
      </div>
      <div style={{ flex: 1, display: "flex", justifyContent: "center", gap: 12 }}>
        {s2.map((p, i) => {
          const isMe = p?.userId === uid;
          const empty = !p;
          return (
            <Circle key={i} p={p} role={row.role} size={52} isMe={isMe} empty={empty}
              canClick={(empty && canJoin && isOpen) || (isMe && isOpen)}
              onClick={() => { if (empty && canJoin && isOpen) onJoin(row.role, "2"); else if (isMe && isOpen) onLeave(); }}
            />
          );
        })}
      </div>
    </div>
  );
}

function SimpleGrid({ participants, max, canJoin, uid, onJoin, onLeave, isOpen }) {
  const slots = Array.from({ length: max }, (_, i) => participants[i] || null);
  return (
    <div style={{ display: "flex", flexWrap: "wrap", gap: 18, justifyContent: "center", padding: "20px 12px" }}>
      {slots.map((p, i) => {
        const isMe = p?.userId === uid;
        const empty = !p;
        return (
          <Circle key={i} p={p} role="MID" size={54} isMe={isMe} empty={empty}
            canClick={(empty && canJoin && isOpen) || (isMe && isOpen)}
            onClick={() => { if (empty && canJoin && isOpen) onJoin(null, null); else if (isMe && isOpen) onLeave(); }}
          />
        );
      })}
    </div>
  );
}

/**
 * Распределяет участников по слотам расстановки.
 * Участники с позицией идут на свои места.
 * Участники без позиции заполняют первые свободные слоты.
 */
function distributeParticipants(participants, formation, side) {
  const sideP = participants.filter(p => p.side === side);
  const withPos = sideP.filter(p => p.position);
  const withoutPos = participants.filter(p => !p.position && !p.side); // без стороны вообще

  const result = {};
  for (const row of formation) {
    result[row.role] = [];
    const byRole = withPos.filter(p => p.position === row.role);
    for (let i = 0; i < row.count; i++) {
      result[row.role].push(byRole[i] || null);
    }
  }

  // Участники без позиции — заполняем первые пустые слоты
  let unpositioned = [...withoutPos];
  for (const row of formation) {
    for (let i = 0; i < row.count; i++) {
      if (!result[row.role][i] && unpositioned.length > 0) {
        result[row.role][i] = unpositioned.shift();
      }
    }
  }

  return result;
}

const MatchLineup = ({ match, participants, onRefresh }) => {
  const { user } = useAuthStore();
  const queryClient = useQueryClient();

  const isParticipant = participants.some(p => p.userId === user?.id);
  const canJoin = !isParticipant && !!user;
  const isOpen = match.status === "OPEN";
  const max = MAX[match.format] || 10;
  const formation = FORMATIONS[match.format] || FORMATIONS.FIVE_A_SIDE;

  // Логика отображения согласно требованиям пользователя:
  // 1. Товарищеский + Сборные = простые кружочки (индивидуальная запись) - FRIENDLY + INDIVIDUAL
  // 2. Товарищеский + Командный = поле футбольное (люди сами делятся на команды) - FRIENDLY + TEAM
  // 3. Рейтинговый + Сборные = поле футбольное с позициями - COMPETITIVE + INDIVIDUAL
  // 4. Рейтинговый + Командный = поле футбольное (команды записываются целиком) - COMPETITIVE + TEAM
  // 5. Турнирный матч всегда показывает поле футбольное
  const showField = match.type === "TOURNAMENT" || 
                    (match.type === "FRIENDLY" && match.participationType === "TEAM") ||
                    (match.type === "COMPETITIVE" && match.participationType === "INDIVIDUAL") ||
                    (match.type === "COMPETITIVE" && match.participationType === "TEAM");

  const joinM = useMutation({
    mutationFn: ({ position, side }) => api.post(`/matches/${match.id}/join`, { position, side }),
    onSuccess: async () => {
      queryClient.invalidateQueries(["match", match.id]);
      await refreshSessionUser();
    },
  });

  const leaveM = useMutation({
    mutationFn: () => api.delete(`/matches/${match.id}/leave`),
    onSuccess: async () => {
      queryClient.invalidateQueries(["match", match.id]);
      await refreshSessionUser();
    },
  });

  const handleJoin = (role, side) => { 
    if (!isOpen || joinM.isPending) return; 
    joinM.mutate({ position: role, side }); 
  };

  const handleLeave = () => { 
    if (!isOpen || leaveM.isPending) return; 
    if (window.confirm("Покинуть матч?")) leaveM.mutate(); 
  };

  const dist1 = distributeParticipants(participants, formation, "1");
  const dist2 = distributeParticipants(participants, formation, "2");

  const err = joinM.error?.response?.data?.message || leaveM.error?.response?.data?.message;

  return (
    <div>
      {err && <div style={{ background: "#f4433618", border: "1px solid #f44336", borderRadius: 8, padding: "10px 14px", color: "#f44336", fontSize: 13, marginBottom: 12 }}>{err}</div>}
      {isOpen && canJoin && <div style={{ background: "#0f346018", border: "1px solid #0f3460", borderRadius: 8, padding: "10px 14px", color: "#60a5fa", fontSize: 13, marginBottom: 12 }}>{showField ? "👆 Нажми на позицию чтобы записаться" : "👆 Нажми на кружок чтобы записаться"}</div>}
      {isParticipant && isOpen && <div style={{ background: "#22c55e18", border: "1px solid #22c55e44", borderRadius: 8, padding: "10px 14px", color: "#22c55e", fontSize: 13, marginBottom: 12 }}>✅ Вы записаны. Нажмите на свой кружок чтобы выйти.</div>}

      {showField ? (
        <div style={{ background: "linear-gradient(180deg,#14532d 0%,#166534 25%,#15803d 50%,#166534 75%,#14532d 100%)", borderRadius: 14, border: "2px solid #14532d", overflow: "hidden", position: "relative" }}>
          <div style={{ position: "absolute", inset: 0, pointerEvents: "none" }}>
            <div style={{ position: "absolute", top: "50%", left: "8%", right: "8%", height: 1, background: "rgba(255,255,255,0.15)" }} />
            <div style={{ position: "absolute", top: "50%", left: "50%", transform: "translate(-50%,-50%)", width: 70, height: 70, borderRadius: "50%", border: "1px solid rgba(255,255,255,0.15)" }} />
            <div style={{ position: "absolute", top: "8%", left: "22%", right: "22%", height: "16%", border: "1px solid rgba(255,255,255,0.1)", borderRadius: 4 }} />
            <div style={{ position: "absolute", bottom: "8%", left: "22%", right: "22%", height: "16%", border: "1px solid rgba(255,255,255,0.1)", borderRadius: 4 }} />
          </div>
          <div style={{ display: "flex", padding: "14px 16px 6px", position: "relative" }}>
            <div style={{ flex: 1, textAlign: "center" }}><span style={{ color: "rgba(255,255,255,0.6)", fontSize: 11, fontWeight: 700, letterSpacing: 1, textTransform: "uppercase" }}>Команда 1</span></div>
            <div style={{ width: 68, textAlign: "center" }}><span style={{ color: "rgba(255,255,255,0.3)", fontSize: 11 }}>{participants.length}/{max}</span></div>
            <div style={{ flex: 1, textAlign: "center" }}><span style={{ color: "rgba(255,255,255,0.6)", fontSize: 11, fontWeight: 700, letterSpacing: 1, textTransform: "uppercase" }}>Команда 2</span></div>
          </div>
          <div style={{ padding: "4px 12px 16px", position: "relative" }}>
            {formation.map((row, i) => (
              <div key={row.role}>
                <Row row={row} t1={dist1[row.role] || []} t2={dist2[row.role] || []} canJoin={canJoin} uid={user?.id} onJoin={handleJoin} onLeave={handleLeave} isOpen={isOpen} />
                {i < formation.length - 1 && <div style={{ height: 1, background: "rgba(255,255,255,0.07)", margin: "0 32px" }} />}
              </div>
            ))}
          </div>
        </div>
      ) : (
        <div style={{ background: "var(--surface)", border: "1px solid var(--border-muted)", borderRadius: 12 }}>
          <div style={{ textAlign: "center", color: "var(--text-dim)", fontSize: 12, paddingTop: 14 }}>{participants.length} / {max} игроков</div>
          <SimpleGrid participants={participants} max={max} canJoin={canJoin} uid={user?.id} onJoin={handleJoin} onLeave={handleLeave} isOpen={isOpen} />
        </div>
      )}
    </div>
  );
};

export default MatchLineup;