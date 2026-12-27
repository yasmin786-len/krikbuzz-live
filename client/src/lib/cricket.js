export const teamScore = (match, index) => {
  const inn = match.state?.innings?.find((i) => i.battingTeam === index);
  return inn ? { runs: inn.runs, wickets: inn.wickets, overs: inn.oversText, text: `${inn.runs}/${inn.wickets}` } : null;
};

export const performers = (match) => {
  const inns = match?.state?.innings || [];
  const bat = inns.flatMap((i) => i.batting.map((b) => ({ ...b, team: match.teams[i.battingTeam] })));
  const bowl = inns.flatMap((i) => i.bowling.map((b) => ({ ...b, team: match.teams[1 - i.battingTeam] })));
  return {
    batter: bat.sort((a, b) => b.runs - a.runs)[0],
    bowler: bowl.sort((a, b) => b.wickets - a.wickets || a.runs - b.runs)[0],
  };
};

export const sr = (b) => (b.balls ? ((b.runs * 100) / b.balls).toFixed(1) : '0.0');
export const econ = (b) => (b.balls ? ((b.runs * 6) / b.balls).toFixed(2) : '0.00');
export const overs = (balls) => `${Math.floor(balls / 6)}.${balls % 6}`;

// Plain statements computed from the stored innings.
export function insights(match) {
  const state = match?.state;
  const inns = state?.innings || [];
  if (!inns.length) return [];
  const now = inns[inns.length - 1];
  const out = [];
  if (state.result) out.push(state.result);
  else if (state.probability) {
    const [a, b] = state.probability.pct;
    const lead = a >= b ? 0 : 1;
    out.push(`${match.teams[lead].name} are ahead on the win estimate at ${Math.max(a, b)}%.`);
  }
  const { batter, bowler } = performers(match);
  if (batter?.balls) out.push(`${batter.name} has ${batter.runs} from ${batter.balls} balls, strike rate ${sr(batter)}.`);
  if (state.requiredRate != null) out.push(`Required rate is ${state.requiredRate} against a current rate of ${now.runRate}.`);
  else out.push(`${match.teams[now.battingTeam].name} scored at ${now.runRate} runs an over.`);
  if (bowler?.wickets) out.push(`${bowler.name} has ${bowler.wickets} for ${bowler.runs}.`);
  return out;
}

export const when = (date, timeZone) => new Date(date).toLocaleString('en-IN', { timeZone, month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
export const clock = (date, timeZone) => new Date(date).toLocaleTimeString('en-IN', { timeZone, hour: 'numeric', minute: '2-digit' });
export const ago = (date) => {
  const s = Math.max(0, (Date.now() - new Date(date)) / 1000);
  if (s < 60) return 'Just now';
  if (s < 3600) return `${Math.floor(s / 60)} min ago`;
  if (s < 86400) return `${Math.floor(s / 3600)} h ago`;
  return `${Math.floor(s / 86400)} d ago`;
};
