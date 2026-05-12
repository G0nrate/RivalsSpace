function resolveMatchTeams(matchData) {
  const participants = matchData?.match?.participants || [];
  const side1 = participants.find((p) => p.side === '1');
  const side2 = participants.find((p) => p.side === '2');
  return {
    team1Name: matchData?.homeTeam?.name || side1?.team?.name || 'TBD',
    team2Name: matchData?.awayTeam?.name || side2?.team?.name || 'TBD',
  };
}

function formatDate(dateTime) {
  if (!dateTime) return 'Время не назначено';
  return new Date(dateTime).toLocaleString('ru-RU', {
    day: '2-digit',
    month: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function roundHeader(phase, round) {
  if (phase === 'LOWER') return `Lower bracket • R${round}`;
  if (phase === 'FINAL') return 'Grand final';
  return `Upper bracket • R${round}`;
}

function TreeMatchCard({ tm, isOrganizer, onScoreRequest }) {
  const { team1Name, team2Name } = resolveMatchTeams(tm);
  const result = tm?.match?.result;
  const status = tm?.match?.status;
  const isDone = status === 'FINISHED';
  const canSetScore = isOrganizer && !isDone && team1Name !== 'TBD' && team2Name !== 'TBD';
  return (
    <div style={{
      background: 'var(--surface)',
      border: `1px solid ${isDone ? '#2f8d57' : 'var(--border-default)'}`,
      borderRadius: 8,
      height: 138,
      overflow: 'hidden',
      display: 'flex',
      flexDirection: 'column',
    }}>
      <div style={{ padding: '6px 8px', fontSize: 11, color: 'var(--muted)', borderBottom: '1px solid var(--border-default)', minHeight: 30, display: 'flex', alignItems: 'center' }}>
        {formatDate(tm?.match?.dateTime)}
      </div>
      <div style={{ padding: 8, display: 'grid', gap: 6, color: 'var(--text)', fontSize: 13, minHeight: 72, alignContent: 'start' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', gap: 10 }}>
          <span>{team1Name}</span>
          <strong>{result?.team1Score ?? '-'}</strong>
        </div>
        <div style={{ display: 'flex', justifyContent: 'space-between', gap: 10 }}>
          <span>{team2Name}</span>
          <strong>{result?.team2Score ?? '-'}</strong>
        </div>
      </div>
      <div style={{ marginTop: 'auto', padding: '6px 8px', borderTop: '1px solid var(--border-default)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', minHeight: 36 }}>
        <span style={{ fontSize: 11, color: status === 'IN_PROGRESS' ? '#f59e0b' : isDone ? '#22c55e' : 'var(--muted)' }}>
          {status === 'IN_PROGRESS' ? 'LIVE' : isDone ? 'Завершен' : 'Ожидание'}
        </span>
        {canSetScore && (
          <button
            type="button"
            onClick={() => onScoreRequest?.(tm)}
            style={{ border: '1px solid var(--stroke)', background: 'var(--surface-inset)', color: 'var(--link-bright)', borderRadius: 6, fontSize: 11, padding: '2px 8px', cursor: 'pointer' }}
          >
            Счет
          </button>
        )}
      </div>
    </div>
  );
}

function phaseColumnOrder(phase) {
  const p = phase || 'UPPER';
  if (p === 'UPPER') return 0;
  if (p === 'LOWER') return 1;
  if (p === 'FINAL') return 2;
  if (p === 'GROUP') return 3;
  return 9;
}

function TreeBracketView({ title, matches, isOrganizer, onScoreRequest }) {
  if (!matches.length) return null;
  const grouped = new Map();
  for (const tm of matches) {
    const phase = tm.phase || 'UPPER';
    const rnd = tm.roundNumber ?? tm.round ?? 1;
    const key = `${phase}-${rnd}`;
    if (!grouped.has(key)) grouped.set(key, []);
    grouped.get(key).push(tm);
  }
  const columns = [...grouped.entries()]
    .map(([key, list]) => {
      const dash = key.indexOf('-');
      const phase = dash >= 0 ? key.slice(0, dash) : key;
      const round = dash >= 0 ? key.slice(dash + 1) : '1';
      const roundNum = Number.parseInt(round, 10) || 1;
      const sorted = [...list].sort((a, b) => (a.slotNumber || a.bracketSlot || 0) - (b.slotNumber || b.bracketSlot || 0));
      return { phase, round: roundNum, list: sorted };
    })
    .sort((a, b) => {
      const pd = phaseColumnOrder(a.phase) - phaseColumnOrder(b.phase);
      if (pd !== 0) return pd;
      return a.round - b.round;
    });
  return (
    <div style={{ marginBottom: 18 }}>
      <div style={{ color: 'var(--text)', fontWeight: 700, marginBottom: 10 }}>{title}</div>
      <div style={{ display: 'flex', gap: 18, overflowX: 'auto', paddingBottom: 8 }}>
        {columns.map((col) => (
          <div key={`${col.phase}-${col.round}`} style={{ minWidth: 240, display: 'grid', gap: 10 }}>
            <div style={{ color: 'var(--muted)', fontSize: 12, fontWeight: 700, textAlign: 'center' }}>
              {roundHeader(col.phase, String(col.round))}
            </div>
            {col.list.map((tm) => (
              <TreeMatchCard key={tm.id} tm={tm} isOrganizer={isOrganizer} onScoreRequest={onScoreRequest} />
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}

function RoundRobinTable({ matches, standings, isOrganizer, onScoreRequest }) {
  const byGroup = matches.filter((m) => m.phase === 'GROUP');
  // Старые сетки лиги могли иметь другую метку фазы — показываем все пары с двумя командами.
  // Fallback для старых данных: не подмешиваем плей-офф (UPPER), иначе ломается вид «лиги».
  const groupMatches =
    byGroup.length > 0
      ? byGroup
      : matches.filter(
          (m) =>
            m.homeTeamId &&
            m.awayTeamId &&
            m.phase !== 'FINAL' &&
            m.phase !== 'LOWER' &&
            m.phase !== 'UPPER',
        );
  const sortedStandings = [...(standings || [])].sort((a, b) => {
    if ((b.points || 0) !== (a.points || 0)) return (b.points || 0) - (a.points || 0);
    if ((b.goalDiff || 0) !== (a.goalDiff || 0)) return (b.goalDiff || 0) - (a.goalDiff || 0);
    return (b.goalsFor || 0) - (a.goalsFor || 0);
  });
  return (
    <div style={{ display: 'grid', gap: 16 }}>
      <div style={{ overflowX: 'auto', border: '1px solid var(--border-default)', borderRadius: 10 }}>
        <table style={{ width: '100%', borderCollapse: 'collapse', color: 'var(--text)', fontSize: 13 }}>
          <thead>
            <tr style={{ background: 'var(--surface-inset)' }}>
              {['#', 'Команда', 'И', 'В', 'Н', 'П', 'ЗМ', 'ПМ', 'РМ', 'О'].map((h) => (
                <th key={h} style={{ padding: 10, textAlign: h === 'Команда' ? 'left' : 'center', color: 'var(--muted)' }}>{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {sortedStandings.map((s, idx) => (
              <tr key={s.id} style={{ borderTop: '1px solid var(--border-default)' }}>
                <td style={{ padding: 10, textAlign: 'center' }}>{idx + 1}</td>
                <td style={{ padding: 10 }}>{s.team?.name || 'Команда'}</td>
                <td style={{ padding: 10, textAlign: 'center' }}>{s.played}</td>
                <td style={{ padding: 10, textAlign: 'center' }}>{s.wins}</td>
                <td style={{ padding: 10, textAlign: 'center' }}>{s.draws}</td>
                <td style={{ padding: 10, textAlign: 'center' }}>{s.losses}</td>
                <td style={{ padding: 10, textAlign: 'center' }}>{s.goalsFor}</td>
                <td style={{ padding: 10, textAlign: 'center' }}>{s.goalsAgainst}</td>
                <td style={{ padding: 10, textAlign: 'center' }}>{s.goalDiff}</td>
                <td style={{ padding: 10, textAlign: 'center', color: '#a78bfa', fontWeight: 700 }}>{s.points}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div style={{ display: 'grid', gap: 8 }}>
        {groupMatches.length === 0 && (
          <div style={{ color: 'var(--muted)', fontSize: 13, padding: 12, textAlign: 'center', border: '1px dashed var(--border-default)', borderRadius: 10 }}>
            Матчи кругового этапа не найдены. Сгенерируйте сетку заново или проверьте данные турнира.
          </div>
        )}
        {groupMatches.map((tm) => (
          <div key={tm.id} style={{ background: 'var(--surface-inset)', border: '1px solid var(--border-default)', borderRadius: 8, padding: 10, color: 'var(--text)', fontSize: 13, display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
            <div>
              <strong>{tm.match?.title || `Тур ${tm.roundNumber || tm.round}`}</strong>
              {tm.match?.result ? ` — ${tm.match.result.team1Score}:${tm.match.result.team2Score}` : ' — не сыгран'}
            </div>
            {isOrganizer && tm?.homeTeam?.name && tm?.awayTeam?.name && tm?.match?.status !== 'FINISHED' && (
              <button
                type="button"
                onClick={() => onScoreRequest?.(tm)}
                style={{ border: '1px solid var(--stroke)', background: 'var(--surface-inset)', color: 'var(--link-bright)', borderRadius: 6, fontSize: 11, padding: '4px 10px', cursor: 'pointer' }}
              >
                Счет и протокол
              </button>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}

export default function TournamentBracketFinal({ 
  matches, 
  isOrganizer,
  onScoreRequest,
  tournamentFormat = 'SINGLE_ELIMINATION',
  standings = [],
}) {
  if (!matches || matches.length === 0) {
    return (
      <div
        className="rs-panel-soft"
        style={{
          textAlign: 'center',
          padding: '40px 22px',
          borderRadius: 14,
          border: '1px dashed rgba(124, 58, 237, 0.45)',
          background: 'var(--surface-inset)',
        }}
      >
        <div style={{ fontSize: 44, marginBottom: 12 }}>🏆</div>
        <h3 style={{ color: 'var(--text)', fontSize: 17, fontWeight: 800, margin: '0 0 10px' }}>
          Турнирная сетка
        </h3>
        <p style={{ color: 'var(--muted)', fontSize: 14, margin: 0 }}>
          Сетка ещё не сгенерирована
        </p>
      </div>
    );
  }

  if (tournamentFormat === 'ROUND_ROBIN') {
    return (
      <RoundRobinTable
        matches={matches || []}
        standings={standings}
        isOrganizer={isOrganizer}
        onScoreRequest={onScoreRequest}
      />
    );
  }

  if (tournamentFormat === 'SINGLE_ELIMINATION' || tournamentFormat === 'DOUBLE_ELIMINATION') {
    const mainTree = (matches || []).filter((m) => (m.phase || 'UPPER') === 'UPPER' || (m.phase || '') === 'FINAL');
    const lowerTree = tournamentFormat === 'DOUBLE_ELIMINATION'
      ? (matches || []).filter((m) => m.phase === 'LOWER')
      : [];

    if (!mainTree.length && !lowerTree.length) {
      return (
        <div style={{ color: 'var(--muted)', textAlign: 'center', padding: 24 }}>
          Сетка еще не сгенерирована
        </div>
      );
    }

    return (
      <div>
        <TreeBracketView
          title={tournamentFormat === 'DOUBLE_ELIMINATION' ? 'Upper bracket' : 'Турнирная сетка'}
          matches={mainTree}
          isOrganizer={isOrganizer}
          onScoreRequest={onScoreRequest}
        />
        {tournamentFormat === 'DOUBLE_ELIMINATION' && (
          <TreeBracketView
            title="Lower bracket"
            matches={lowerTree}
            isOrganizer={isOrganizer}
            onScoreRequest={onScoreRequest}
          />
        )}
      </div>
    );
  }

  const fallbackTree = (matches || []).filter((m) => (m.phase || 'UPPER') === 'UPPER' || (m.phase || '') === 'FINAL');
  if (!fallbackTree.length) {
    return (
      <div style={{ color: 'var(--muted)', textAlign: 'center', padding: 24 }}>
        Сетка ещё не сгенерирована
      </div>
    );
  }
  return (
    <TreeBracketView
      title="Турнирная сетка"
      matches={fallbackTree}
      isOrganizer={isOrganizer}
      onScoreRequest={onScoreRequest}
    />
  );
}