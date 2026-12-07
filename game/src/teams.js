// The two fictional clubs of the Harbour City Premier League and their 4-4-2
// formations. Every name here is invented for this game; nothing is borrowed
// from a real club or a commercial game.

import { PITCH } from './pitch.js';

export const CLUBS = [
  {
    name: 'North Quay Mariners',
    short: 'MAR',
    kit: '#0e7c7b',
    kitTrim: '#ffffff',
    shorts: '#f2f2f2',
    crowd: '#0e7c7b',
  },
  {
    name: 'South Dock Rovers',
    short: 'ROV',
    kit: '#b3202c',
    kitTrim: '#ffd23f',
    shorts: '#1c2733',
    crowd: '#b3202c',
  },
];

export const LEAGUE = 'Harbour City Premier League';
export const STADIUM = 'Quayside Arena';

// 4-4-2 spots for a team attacking to the right (positive x). A team
// attacking left mirrors x across the pitch.
const SPOTS = [
  { role: 'GK', num: 1, name: 'T. Alden', x: 45, y: 340 },
  { role: 'DF', num: 2, name: 'R. Kovac', x: 205, y: 140 },
  { role: 'DF', num: 3, name: 'M. Ferreira', x: 195, y: 280 },
  { role: 'DF', num: 4, name: 'D. Osei', x: 195, y: 400 },
  { role: 'DF', num: 5, name: 'L. Brandt', x: 205, y: 540 },
  { role: 'MF', num: 6, name: 'K. Tanaka', x: 430, y: 140 },
  { role: 'MF', num: 7, name: 'S. Marino', x: 445, y: 285 },
  { role: 'MF', num: 8, name: 'P. Duarte', x: 445, y: 395 },
  { role: 'MF', num: 9, name: 'A. Novak', x: 430, y: 540 },
  { role: 'FW', num: 10, name: 'E. Solberg', x: 650, y: 270 },
  { role: 'FW', num: 11, name: 'J. Whitfield', x: 650, y: 410 },
];

const AWAY_NAMES = [
  'H. Grange', 'C. Beaumont', 'F. Diallo', 'N. Petrov', 'O. Lindgren',
  'V. Costa', 'W. Ashford', 'I. Kaminski', 'G. Moreau', 'R. Salazar', 'D. Mensah',
];

export function makeTeam(teamIndex) {
  const attackRight = teamIndex === 0;
  return SPOTS.map((spot, i) => {
    const x = attackRight ? spot.x : PITCH.W - spot.x;
    return {
      id: teamIndex * 100 + spot.num,
      team: teamIndex,
      role: spot.role,
      num: spot.num,
      name: teamIndex === 0 ? spot.name : AWAY_NAMES[i],
      x,
      y: spot.y,
      homeX: x,
      homeY: spot.y,
      vx: 0,
      vy: 0,
      dir: attackRight ? 0 : Math.PI,
      stamina: 100,
      speed: spot.role === 'FW' ? 178 : spot.role === 'GK' ? 158 : 168,
      targetX: x,
      targetY: spot.y,
      decisionT: 0,
      pressing: false,
      kickT: 0,
    };
  });
}
