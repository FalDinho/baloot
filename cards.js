/* رسم ورق البلوت: شايب وبنت وولد بلبس سعودي، كلها SVG مرسومة هنا */
(function (root) {
  const RED = '#c4162a', INK = '#1c1718', GOLD = '#d9a032', SKIN = '#d9a074', SHADE = '#b97b50';
  const PIP = {
    S: 'M0-10C3-5 10-1 10 4C10 8 5 10 1.6 6.6C1.8 9 2.6 10.6 4 12H-4C-2.6 10.6-1.8 9-1.6 6.6C-5 10-10 8-10 4C-10-1-3-5 0-10Z',
    H: 'M0 11C-4 6-10 2-10-4C-10-8-7-10-4.8-10C-2.4-10-.8-8.4 0-6.4C.8-8.4 2.4-10 4.8-10C7-10 10-8 10-4C10 2 4 6 0 11Z',
    D: 'M0-11C2.4-6.6 5-3.4 8.4 0C5 3.4 2.4 6.6 0 11C-2.4 6.6-5 3.4-8.4 0C-5-3.4-2.4-6.6 0-11Z',
    C: 'M0-10.5A4.9 4.9 0 0 1 4.3-3.2A4.9 4.9 0 1 1 1.6 4.6C1.8 8 2.6 10.4 4 12H-4C-2.6 10.4-1.8 8-1.6 4.6A4.9 4.9 0 1 1-4.3-3.2A4.9 4.9 0 0 1 0-10.5Z'
  };
  const col = s => s === 'H' || s === 'D' ? RED : INK;
  const pip = (s, x, y, k, flip) => `<path d="${PIP[s]}" fill="${col(s)}" transform="translate(${x} ${y}) scale(${k})${flip ? ' rotate(180)' : ''}"/>`;
  const L = 34, R = 67, M = 50.5;
  const LAY = {
    7: [[L, 34], [R, 34], [M, 53], [L, 72.5], [R, 72.5], [L, 111], [R, 111]],
    8: [[L, 34], [R, 34], [M, 53], [L, 72.5], [R, 72.5], [M, 92], [L, 111], [R, 111]],
    9: [[L, 30], [R, 30], [L, 58], [R, 58], [M, 72.5], [L, 87], [R, 87], [L, 115], [R, 115]],
    T: [[L, 30], [R, 30], [M, 44], [L, 58], [R, 58], [L, 87], [R, 87], [M, 101], [L, 115], [R, 115]]
  };
  const eyes = (y, c) => `<path d="M43.4 ${y}q2.2-1.8 4.4 0M52.2 ${y}q2.2-1.8 4.4 0" stroke="${c}" stroke-width="1.3" fill="none" stroke-linecap="round"/><circle cx="45.7" cy="${y + .8}" r="1.25" fill="${INK}"/><circle cx="54.3" cy="${y + .8}" r="1.25" fill="${INK}"/><path d="M50 ${y + 1.5}v4.4q-1.6.8-2 .1" stroke="${SHADE}" stroke-width="1" fill="none"/>`;
  const face = `<path d="M39.5 32C39.5 24 60.5 24 60.5 32V39C60.5 48 55 53.5 50 53.5S39.5 48 39.5 39Z" fill="${SKIN}"/><path d="M50 25.5C60.5 25.5 60.5 29 60.5 32V39C60.5 48 55 53.5 50 53.5C56 48 57 38 54 27Z" fill="${SHADE}" opacity=".32"/>`;
  const agal = `<path d="M35 26.5Q50 17.5 65 26.5M34.4 30Q50 21 65.6 30" stroke="${INK}" stroke-width="2.7" fill="none" stroke-linecap="round"/>`;
  const GH = 'M50 11C36 11 32 22 32 33C32 46 27 54 22 66L40 69C37 56 38 44 40.5 34Q50 26 59.5 34C62 44 63 56 60 69L78 66C73 54 68 46 68 33C68 22 64 11 50 11Z';
  const WHO = {
    // شايب: شماغ وبشت ولحية بيضاء
    K: c => `<path d="M14 73C16 58 32 54 50 54S84 58 86 73Z" fill="${c === RED ? '#5a2417' : '#26201f'}"/><path d="M41 54L50 73L59 54Z" fill="#fffdf6"/><path d="M39 53.5L47.5 73M61 53.5L52.5 73" stroke="${GOLD}" stroke-width="3"/>${face}
      <path d="M39.5 37C39 53 44 63 50 65C56 63 61 53 60.5 37Q58 43.5 54 43.5Q50 42 46 43.5Q42 43.5 39.5 37Z" fill="#f1eee8"/><path d="M46.5 47.5Q50 49.6 53.5 47.5" stroke="#9c4b3d" stroke-width="1.4" fill="none"/>${eyes(35.6, '#cfcac2')}
      <path d="${GH}" fill="#fff"/><path d="${GH}" fill="url(#shm)"/><path d="${GH}" fill="none" stroke="#a51225" stroke-width=".7"/>${agal}`,
    // بنت: شيلة وحلي ذهب
    Q: c => `<path d="M16 73C18 58 34 53 50 53S82 58 84 73Z" fill="${c === RED ? '#8c1230' : '#1f4b56'}"/>${face}<path d="M46 47Q50 50.4 54 47Q50 45.8 46 47Z" fill="#b8293a"/>${eyes(36, INK)}
      <path d="M50 11C34 11 30 25 31 38C32 52 28 60 25 70L45 73Q35 50 40 34Q50 23 60 34Q65 50 55 73L75 70C72 60 68 52 69 38C70 25 66 11 50 11Z" fill="${INK}"/>
      <path d="M40 34Q50 23 60 34Q65 50 55 73M45 73Q35 50 40 34" fill="none" stroke="${GOLD}" stroke-width="1.5"/>
      <path d="M38 27Q50 17 62 27" fill="none" stroke="${GOLD}" stroke-width="2.2"/><path d="M50 21.5l2.6 4.6L50 30.6l-2.6-4.5Z" fill="${c === RED ? RED : '#19a08f'}" stroke="${GOLD}" stroke-width=".9"/>
      <path d="M41 61Q50 69 59 61" fill="none" stroke="${GOLD}" stroke-width="2"/><g fill="${GOLD}"><circle cx="43" cy="63.4" r="1.6"/><circle cx="46.5" cy="65.4" r="1.6"/><circle cx="50" cy="66.6" r="2.1"/><circle cx="53.5" cy="65.4" r="1.6"/><circle cx="57" cy="63.4" r="1.6"/></g>`,
    // ولد: غترة بيضاء وثوب
    J: c => `<path d="M16 73C18 58 34 54 50 54S82 58 84 73Z" fill="${c === RED ? '#e9d9bd' : '#dfe3e2'}"/><path d="M45 53L50 59L55 53L58 56L50 64L42 56Z" fill="#fffdf6" stroke="#b9ab92" stroke-width=".7"/><path d="M50 64V73" stroke="#b9ab92" stroke-width="1"/><circle cx="50" cy="68.5" r="1" fill="${GOLD}"/>${face}
      <path d="M43.6 45Q46.6 41.8 50 43.6Q53.4 41.8 56.4 45Q53 45.4 50 44.8Q47 45.4 43.6 45Z" fill="${INK}"/><path d="M47 48Q50 50 53 48" stroke="#9c4b3d" stroke-width="1.3" fill="none"/>${eyes(35.6, INK)}
      <path d="${GH}" fill="#fff" stroke="#c9bfae" stroke-width=".7"/><path d="M66 31C67 46 72 55 76 65L68 67.4C65 56 66 44 66 31ZM34 31C33 46 28 55 24 65L28 66C33 55 35 44 34 31Z" fill="#d9d2c4"/>${agal}`
  };
  const band = (y, c) => `<rect x="17" y="${y}" width="66" height="6" fill="${c}"/><path d="${[0, 1, 2, 3, 4, 5].map(i => `M${17 + i * 11} ${y + 6}l5.5-6l5.5 6Z`).join('')}" fill="${GOLD}"/>`;

  // الصور الحقيقية إذا انضافت في pack.js
  const PK = root.BALOOT_PACK || { images: [] }, has = n => PK.images.includes(n), url = n => PK.dir + n + '.' + PK.ext;
  const photo = n => `<image href="${url(n)}" width="100" height="145" preserveAspectRatio="xMidYMid slice" clip-path="url(#cr)"/>`;
  const icon = (n, x, y, w, flip) => `<image href="${url(n)}" x="${-w / 2}" y="${-w / 2}" width="${w}" height="${w}" transform="translate(${x} ${y})${flip ? ' rotate(180)' : ''}"/>`;
  PK.images.forEach(n => { new Image().src = url(n); });

  for (const [n, sel] of [['rug', '.rug'], ['bg', '.table']]) if (has(n)) for (const e of document.querySelectorAll(sel)) { { e.style.background = `url(${url(n)}) center/${n === 'bg' ? 'cover' : '100% 100%'}`; e.classList.add('img'); } }
  for (const [n, v, q] of [['home', '--home', 'pic'], ['home-m', '--homem', 'picm']]) if (has(n)) { const e = document.getElementById('home'); e.style.setProperty(v, `url(${url(n)})`); e.classList.add(q); }
  if (has('logo')) document.getElementById('logo').innerHTML = `<img src="${url('logo')}" alt="جلسة بلوت">`;
  root.avatarSVG = kind => kind && has(kind) ? `<img ${kind.length === 1 ? 'class="ic" ' : ''}src="${url(kind)}" alt="">` : kind === 'seat' ? '<svg viewBox="0 0 60 60" aria-hidden="true"><path d="M30 18V42M18 30H42" stroke="#46302a" stroke-width="5" stroke-linecap="round"/></svg>' : has('avatar') ? `<img src="${url('avatar')}" alt="">` : '<svg viewBox="0 0 60 60" aria-hidden="true"><path d="M30 9C19 9 16 18 16 27C16 37 12 43 9 50Q30 62 51 50C48 43 44 37 44 27C44 18 41 9 30 9Z" fill="#fdf3df"/><path d="M22 24Q30 18 38 24V32C38 39 34 43 30 43S22 39 22 32Z" fill="#8a6f58"/><path d="M17.500 20Q30 11 42.500 20M17 23.500Q30 14.500 43 23.500" fill="none" stroke="#1c1718" stroke-width="2.400"/></svg>';

  root.cardSVG = function (c) {
    const s = c[0], r = c[1], k = col(s), n = r === 'T' ? '10' : r;
    // ورقة بيضاء نظيفة: رقم كبير وعلامة تحته في الزاوية، لأن اليد ما يبان منها إلا طرفها
    const corner = `<text x="13.5" y="26" text-anchor="middle" font-family="'Readex Pro',Arial,sans-serif" font-weight="600" font-size="27" ${r === 'T' ? 'textLength="23" lengthAdjust="spacingAndGlyphs"' : ''} fill="${k}">${n}</text>${pip(s, 13.5, 40, .82)}`;
    let mid;
    if (has(r)) { // الإطار المطرز حول الأيقونة، ومقلوبها تحت
      const top = icon(r, 53, 44.5, 45);
      mid = `<g>${has('frame') ? `<image href="${url('frame')}" x="27" y="13" width="52" height="119" preserveAspectRatio="none"/>` : ''}</g><g transform="translate(0 0)">${top.replace('translate(53', 'translate(53')}</g><g transform="rotate(180 53 72.5)">${top}</g>${pip(s, 53, 72.5, .78)}`;
    } else if (r === 'A') mid = has(s) ? icon(s, 50, 72.5, 62) : pip(s, 50, 72.5, 2.6);
    else if (WHO[r]) {
      const half = `<g>${WHO[r](k)}</g>`;
      mid = `<g transform="translate(53 72.5) scale(.8 .92) translate(-50 -72.5)"><rect x="17" y="10" width="66" height="125" rx="3" fill="${k === RED ? '#fbe9cf' : '#eef0e4'}"/><g clip-path="url(#ch)">${half}</g><g transform="rotate(180 50 72.5)"><g clip-path="url(#ch)">${half}</g></g>${band(69.5, k)}<rect x="17" y="10" width="66" height="125" rx="3" fill="none" stroke="${k}" stroke-width="1.1"/></g>`;
    } else mid = LAY[r].map(([x, y]) => pip(s, x, y, r === '7' || r === '8' ? 1.08 : .98, y > 73)).join('');
    return `<svg viewBox="0 0 100 145" aria-hidden="true"><rect x=".5" y=".5" width="99" height="144" rx="7" fill="#fff" stroke="#c9c2b6"/>${mid}${corner}<g transform="rotate(180 50 72.5)">${corner}</g></svg>`;
  };
  root.backSVG = () => '<svg viewBox="0 0 100 145" aria-hidden="true"><use href="#back"/></svg>';
  root.suitSVG = s => `<svg class="su" viewBox="-12 -12 24 25" aria-hidden="true"><path d="${PIP[s]}" fill="${col(s)}"/></svg>`;

  const zig = (y, h, c) => `<path d="${Array.from({ length: 6 }, (_, i) => `M${8 + i * 14} ${y + h}l7-${h}l7 ${h}Z`).join('')}" fill="${c}"/>`;
  const defs = document.createElement('div');
  defs.innerHTML = `<svg width="0" height="0" style="position:absolute" aria-hidden="true"><defs>
    <pattern id="shm" width="5" height="5" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><path d="M0 0h2.6v2.6H0ZM2.6 2.6H5V5H2.6Z" fill="#c4162a"/></pattern>
    <clipPath id="ch"><rect x="17" y="10" width="66" height="62.6"/></clipPath>
    <clipPath id="cr"><rect x=".5" y=".5" width="99" height="144" rx="7"/></clipPath>
    ${has('back') ? `<g id="back">${photo('back')}</g>` : ''}<g id="${has('back') ? 'back0' : 'back'}"><rect x=".5" y=".5" width="99" height="144" rx="7" fill="#fffefb" stroke="#b8a88d"/><rect x="8" y="8" width="84" height="129" rx="3" fill="#7d1526"/>
      ${zig(12, 11, '#f0dfbd')}${zig(16, 7, INK)}<rect x="8" y="27" width="84" height="3" fill="#e58a1f"/><rect x="8" y="115" width="84" height="3" fill="#e58a1f"/><g transform="rotate(180 50 72.5)">${zig(12, 11, '#f0dfbd')}${zig(16, 7, INK)}</g>
      ${[0, 1, 2].map(i => `<g transform="translate(${22 + i * 28} 72.5)"><path d="M0-34L13 0L0 34L-13 0Z" fill="#f0dfbd"/><path d="M0-25L9.5 0L0 25L-9.5 0Z" fill="${INK}"/><path d="M0-15L6 0L0 15L-6 0Z" fill="#e58a1f"/></g>`).join('')}</g>
    </defs></svg>`;
  document.body.prepend(defs.firstChild);
})(self);
