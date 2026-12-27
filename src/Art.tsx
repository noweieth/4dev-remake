import { useId, type ReactNode } from 'react'

function Coin({
  kind,
  x,
  y,
  r,
  angle,
}: {
  kind: 'eth' | 'bnb' | 'sol' | 'base'
  x: number
  y: number
  r: number
  angle: number
}) {
  const [light, mid, dark] = {
    eth: ['#e3e4ff', '#8e8aff', '#353274'],
    bnb: ['#fff1a5', '#ffbb24', '#8e4603'],
    sol: ['#c3a8ff', '#856ef3', '#202032'],
    base: ['#8ad2ff', '#3978fd', '#102bae'],
  }[kind]
  return (
    <g transform={`translate(${x} ${y}) rotate(${angle}) scale(${r / 50})`}>
      <defs>
        <linearGradient id={`${kind}metal`} x1="0" x2="0" y1="0" y2="1">
          {[
            [0, light],
            [0.2, mid],
            [0.41, dark],
            [0.59, mid],
            [0.72, light],
            [0.86, mid],
            [1, dark],
          ].map(([s, c]) => (
            <stop key={s} offset={s} stopColor={String(c)} />
          ))}
        </linearGradient>
        <linearGradient id={`${kind}face`} x1=".15" y1="0" x2=".82" y2="1">
          <stop stopColor={kind === 'sol' ? '#4e4f71' : light} />
          <stop offset=".53" stopColor={kind === 'sol' ? '#191c2b' : mid} />
          <stop offset="1" stopColor={kind === 'sol' ? '#02020d' : dark} />
        </linearGradient>
      </defs>
      <g className={'float ' + kind}>
        <ellipse cx="4" cy="16" rx="42" ry="54" fill={mid} opacity=".25" filter="url(#fuzz)" />
        <path d="M0-50H12C66-50 66 50 12 50H0Z" fill={`url(#${kind}metal)`} stroke={mid} />
        <g transform="scale(.8 1)">
          <circle r="50" fill={`url(#${kind}metal)`} stroke={light} strokeWidth="1.7" />
          <circle r="45" fill={`url(#${kind}face)`} stroke={dark} strokeWidth="1.6" />
          <circle r="42.5" fill="none" stroke={light} strokeWidth="1" opacity=".6" />
          {kind === 'eth' && (
            <g>
              <path fill="white" d="M0-35 -21 1 0 13Z" />
              <path fill="#603acb" d="M0-35 21 1 0 13Z" />
              <path fill="#ccc3ff" d="M0-9 -21 1 0 13Z" />
              <path fill="#4035a1" d="M0-9 21 1 0 13Z" />
              <path fill="white" d="M0 17 -21 5 0 35Z" />
              <path fill="#5845cf" d="M0 17 21 5 0 35Z" />
            </g>
          )}
          {kind === 'bnb' && (
            <path
              fill="#fffbea"
              d="M0-33 20-13 12-5 0-17 -12-5 -20-13ZM0 33 20 13 12 5 0 17 -12 5 -20 13ZM0-9 9 0 0 9 -9 0ZM-25-8 -17 0 -25 8 -33 0ZM25-8 33 0 25 8 17 0Z"
            />
          )}
          {kind === 'sol' && (
            <path fill="url(#solstripe)" d="M-17-23H28L17-11H-28ZM-28-6H17L28 6H-17ZM-17 11H28L17 23H-28Z" />
          )}
          {kind === 'base' && <path fill="white" d="M-29-3A30 30 0 1 1-29 3H6V-3Z" />}
          <path d="M-45-4A45 45 0 0 1 42-17Q-25-22-41 19Z" fill="white" opacity=".1" />
        </g>
      </g>
    </g>
  )
}

export function OrbitalArt() {
  return (
    <svg className="orbitArt" viewBox="0 0 650 380" aria-hidden="true">
      <defs>
        <filter id="fuzz" x="-90%" y="-90%" width="280%" height="280%">
          <feGaussianBlur stdDeviation="14" />
        </filter>
        <filter id="light" x="-60%" y="-60%" width="220%" height="220%">
          <feGaussianBlur stdDeviation="3.5" />
        </filter>
        <linearGradient id="solstripe" x1="0" x2=".4" y1="0" y2="1">
          <stop stopColor="#00ffb8" />
          <stop offset=".46" stopColor="#48cdfd" />
          <stop offset="1" stopColor="#b647ff" />
        </linearGradient>
        <linearGradient id="arc">
          <stop stopColor="#8885fc" stopOpacity=".08" />
          <stop offset=".25" stopColor="#9292fc" stopOpacity=".7" />
          <stop offset=".6" stopColor="#bac2f9" stopOpacity=".12" />
          <stop offset="1" stopColor="#979ffe" stopOpacity=".7" />
        </linearGradient>
        <linearGradient id="lid" x1="0" y1="0" x2=".5" y2="1">
          <stop stopColor="#c8daff" />
          <stop offset=".18" stopColor="#525f91" />
          <stop offset=".48" stopColor="#21254f" />
          <stop offset=".87" stopColor="#4e5386" />
          <stop offset="1" stopColor="#7b83b1" />
        </linearGradient>
        <linearGradient id="edge" x1="0" y1=".4" x2="1" y2=".7">
          <stop stopColor="#b2f4fa" />
          <stop offset=".04" stopColor="#414c64" />
          <stop offset=".49" stopColor="#272a43" />
          <stop offset=".53" stopColor="#bbc2ff" />
          <stop offset=".55" stopColor="#4c537d" />
          <stop offset=".76" stopColor="#0e1120" />
          <stop offset=".98" stopColor="#666dac" />
          <stop offset="1" stopColor="#ccd2ff" />
        </linearGradient>
        <linearGradient id="front" x1="0" y1="0" x2="1" y2="1">
          <stop stopColor="#a8b8ff" />
          <stop offset=".12" stopColor="#41436b" />
          <stop offset=".45" stopColor="#16182f" />
          <stop offset=".84" stopColor="#0b0b1d" />
          <stop offset="1" stopColor="#414453" />
        </linearGradient>
        <linearGradient id="side" x1="0" x2=".83" y1="0" y2="1">
          <stop stopColor="#5f7caf" />
          <stop offset=".26" stopColor="#222649" />
          <stop offset=".68" stopColor="#10112c" />
          <stop offset="1" stopColor="#545279" />
        </linearGradient>
        <linearGradient id="neon" x1="0" x2="1" y1="0" y2="0">
          <stop stopColor="#7dff39" />
          <stop offset=".32" stopColor="#e5ffb7" />
          <stop offset=".54" stopColor="#95ff4b" />
          <stop offset=".78" stopColor="#5af48c" />
          <stop offset="1" stopColor="#95ff4b" />
        </linearGradient>
        <pattern id="perforated" width="5.8" height="5.8" patternUnits="userSpaceOnUse">
          <circle fill="#949bd4" opacity=".64" cx="2" cy="2" r=".86" />
        </pattern>
        <path id="spark" d="M0-8Q.6-.5 7 0Q.6.5 0 8Q-.5.5-7 0Q-.5-.5 0-8" />
        <path
          id="lidpath"
          d="M-125-4Q-139-13-120-21L-19-64Q-4-70 10-64L122-21Q139-14 123-5L20 43Q4 51-12 44Z"
        />
        <path id="belt" d="M-131-14V2Q-131 9-121 13L-12 61Q5 68 20 61L121 14Q131 10 131 1V-14L2 41Z" />
      </defs>
      {Array.from({ length: 66 }, (_, i) => (
        <circle
          key={i}
          cx={39 + ((i * 7919) % 560)}
          cy={15 + ((i * i * 311) % 343)}
          r={i % 4 === 0 ? 1.2 : 0.75}
          opacity={0.2 + (i % 6) * 0.1}
          fill={i % 3 ? '#c1c3ff' : '#a6ff63'}
        />
      ))}
      <g fill="none">
        <ellipse cx="334" cy="198" rx="271" ry="107" stroke="url(#arc)" transform="rotate(-19 334 198)" />
        <ellipse
          cx="334"
          cy="198"
          rx="302"
          ry="134"
          stroke="#8486bf"
          strokeOpacity=".42"
          strokeDasharray="3 7"
          transform="rotate(-19 334 198)"
        />
        <ellipse cx="335" cy="190" rx="257" ry="92" stroke="url(#arc)" transform="rotate(21 335 190)" />
        <ellipse
          cx="341"
          cy="200"
          rx="187"
          ry="157"
          stroke="#7478bf"
          strokeDasharray="2 7"
          opacity=".48"
          transform="rotate(-24 341 200)"
        />
      </g>
      <Coin kind="sol" x={151} y={84} r={43} angle={-23} />
      <Coin kind="base" x={458} y={54} r={26} angle={24} />
      <ellipse cx="340" cy="318" rx="116" ry="19" fill="#5358ff" opacity=".4" filter="url(#fuzz)" />
      <g className="cubeFloat">
        <g transform="translate(337 121) rotate(-7)">
          <use href="#belt" y="145" fill="url(#edge)" stroke="#97a0cd" />
          <use href="#lidpath" y="152" fill="#99ff57" filter="url(#fuzz)" opacity=".5" />
          <use href="#belt" y="139" fill="url(#neon)" />
          <use href="#belt" y="135" fill="url(#edge)" />
          <path
            d="M-132-15V127Q-132 136-122 141L-10 190Q4 197 20 190L121 143Q132 139 132 126V-15Z"
            fill="url(#edge)"
            stroke="#abb4f4"
          />
          <path
            d="M-129-7V123Q-129 133-119 138L-10 185Q3 190 3 177V54Q3 43-7 39Z"
            fill="url(#front)"
            stroke="#8996c5"
          />
          <path
            d="M129-8V124Q129 135 120 139L22 185Q11 191 11 178V55Q11 43 20 39Z"
            fill="url(#side)"
            stroke="#858cc8"
          />
          <g transform="matrix(.96 .428 0 1 -123 6)">
            <rect width="124" height="128" rx="11" fill="none" stroke="#858dc0" opacity=".65" />
            <path d="M1 9Q1 0 10 0H104L10 127Q1 126 1 115Z" fill="white" opacity=".037" />
            <image href="/mark.png" x="14" y="24" width="96" height="78" filter="url(#light)" opacity=".44" />
            <image href="/mark.png" x="14" y="24" width="96" height="78" />
            {[9, 115].map((x) =>
              [10, 117].map((y) => (
                <circle key={x + ' ' + y} cx={x} cy={y} r="1.6" stroke="#8e97bf" fill="#17182c" />
              )),
            )}
          </g>
          <g transform="matrix(.9 -.425 0 1 17 49)">
            <rect width="118" height="128" rx="9" fill="none" stroke="#7c85c2" />
            <rect x="8" y="9" width="102" height="110" rx="7" fill="url(#perforated)" />
            {[0, 1, 2].map((i) => (
              <g key={i} transform={`translate(0 ${i * 22})`}>
                <rect x="18" y="36" width="82" height="10" rx="5" stroke="#454e80" fill="#070b17" />
                <rect
                  x="21"
                  y="39"
                  width={41 + i * 14}
                  height="4"
                  rx="2"
                  fill="#91ff5a"
                  filter="url(#light)"
                />
                <rect x="21" y="39" width={41 + i * 14} height="4" rx="2" fill="url(#neon)" />
              </g>
            ))}
          </g>
          <use href="#belt" y="4" fill="#90ff47" filter="url(#light)" />
          <use href="#belt" y="3" fill="url(#neon)" stroke="#c9ff96" />
          <use href="#belt" y="-2" fill="url(#edge)" />
          <use href="#lidpath" fill="url(#lid)" stroke="#c3c7ff" strokeWidth="2" />
          <use href="#lidpath" fill="#171a3c" stroke="#8a91c8" transform="translate(0 -1) scale(.88 .85)" />
          <g transform="translate(0 -11) scale(1 .43) rotate(-41)">
            <rect x="-76" y="-76" width="152" height="152" rx="20" fill="url(#side)" />
            {[63, 47, 33].map((r, i) => (
              <rect
                key={i}
                x={-r}
                y={-r}
                width={2 * r}
                height={2 * r}
                rx="13"
                stroke={i === 2 ? '#a1ff5b' : '#b3b8ff'}
                strokeWidth="2"
                fill="none"
                opacity={0.34 + i * 0.26}
              />
            ))}
            <rect x="-20" y="-20" width="40" height="40" rx="7" fill="#96ff4c" filter="url(#light)" />
            <rect x="-19" y="-19" width="38" height="38" rx="6" fill="url(#neon)" />
          </g>
        </g>
      </g>
      <path d="M75 281C111 386 528 246 591 128" fill="none" stroke="url(#arc)" strokeWidth="1.2" />
      <path d="M348 288Q401 271 452 242" fill="none" stroke="#b0beff" strokeOpacity=".54" />
      <Coin kind="eth" x={532} y={182} r={51} angle={19} />
      <Coin kind="bnb" x={140} y={286} r={33} angle={-19} />
      {[
        [68, 177, 1],
        [252, 42, 0.95],
        [597, 97, 1.3],
        [485, 293, 1],
        [224, 338, 0.78],
        [538, 252, 0.62],
        [181, 197, 0.66],
        [390, 30, 0.58],
      ].map(([x, y, s], i) => (
        <g key={i} transform={`translate(${x} ${y}) scale(${s})`} fill={i % 2 ? '#fff' : '#acff65'}>
          <use href="#spark" filter="url(#light)" />
          <use className="spark" href="#spark" style={{ animationDelay: `-${i * 0.36}s` }} />
        </g>
      ))}
    </svg>
  )
}

export type Tool =
  | 'wallets'
  | 'send'
  | 'swap'
  | 'collect'
  | 'generate'
  | 'import'
  | 'tokens'
  | 'balances'
  | 'backup'
  | 'convert'
  | 'receive'
  | 'activity'
const palette = {
  green: ['#d6ffaf', '#8aff48', '#3eae2e', '#186d3d'],
  violet: ['#eadbff', '#ac87ff', '#7955ec', '#3c2b9a'],
  blue: ['#c6f6ff', '#56cbff', '#3975ef', '#263d91'],
  amber: ['#fff7af', '#ffca5b', '#f38430', '#944310'],
  pink: ['#ffd3ea', '#ff86b9', '#e53b91', '#85275a'],
  teal: ['#cefff3', '#57ffd0', '#04baad', '#146c84'],
}
const colors: Record<Tool, keyof typeof palette> = {
  wallets: 'green',
  send: 'violet',
  swap: 'blue',
  collect: 'amber',
  generate: 'teal',
  import: 'blue',
  tokens: 'pink',
  balances: 'green',
  backup: 'violet',
  convert: 'amber',
  receive: 'teal',
  activity: 'pink',
}
export function ToolArt({ tool }: { tool: Tool }) {
  const id = useId(),
    [a, b, c, d] = palette[colors[tool]]
  const g = `url(#${id}g)`,
    h = `url(#${id}h)`
  const shape = (path: string, fill = g, depth = 5) => (
    <g>
      <path d={path} transform={`translate(0 ${depth})`} fill={d} stroke={c} />
      <path d={path} fill={fill} stroke={a} strokeWidth="1.15" strokeLinejoin="round" />
    </g>
  )
  const art: Record<Tool, ReactNode> = {
    wallets: (
      <g transform="rotate(-10 40 40)">
        {shape('M9 26Q9 19 15 18L55 10Q62 9 62 16V47L9 53Z', h)}
        <rect x="19" y="17" width="45" height="34" rx="4" fill="#edfaff" transform="rotate(5 43 35)" />
        {shape('M9 23Q10 27 17 27H62Q69 27 69 34V59Q69 66 62 66H16Q9 66 9 59Z')}
        {shape('M70 38H54A9 9 0 0 0 54 56H70Q73 56 73 53V41Q73 38 70 38Z', h, 2)}
        <circle cx="55" cy="47" r="3.4" fill="white" />
      </g>
    ),
    send: (
      <g transform="rotate(5 40 40)">
        {shape('M5 35 71 7 52 67 31 50 19 59 20 42Z', h)}
        {shape('M5 35 71 7 25 43Z', g, 2)}
        {shape('M32 48 71 7 52 66Z', g, 3)}
        <path d="M25 44 71 7 31 48 24 59Z" fill={c} />
      </g>
    ),
    swap: (
      <g transform="rotate(-13 40 40)">
        {shape('M12 29Q13 19 24 19H49V9L70 26 49 42V32H23Q16 32 12 39Z')}
        {shape('M68 48Q67 58 56 58H31V68L10 51 31 35V45H57Q64 45 68 38Z', h)}
      </g>
    ),
    collect: (
      <g transform="rotate(-9 40 40)">
        {[50, 39, 28].map((y) => (
          <g key={y} transform={`translate(29 ${y})`}>
            <path d="M-23 0v9a23 10 0 0 0 46 0V0Z" fill={h} stroke={c} />
            <ellipse rx="23" ry="10" fill={g} stroke={a} />
            <ellipse rx="17" ry="7" fill="none" stroke={c} />
          </g>
        ))}
        <g transform="translate(53 43) rotate(25)">
          <ellipse cx="4" cy="2" rx="19" ry="24" fill={d} stroke={c} />
          <ellipse rx="19" ry="24" fill={g} stroke={a} strokeWidth="2" />
          <ellipse rx="15" ry="19" fill={h} stroke={c} />
          <path d="M0-13 9 0 0 13-9 0Z" fill={a} />
        </g>
      </g>
    ),
    generate: (
      <g transform="rotate(10 40 40)">
        {shape('M8 20 37 6 66 20 66 52 37 68 8 52Z', h)}
        <path d="M8 20 37 34 66 20 37 6Z" fill={g} />
        <path d="M8 20 37 34V68L8 52Z" fill={b} />
        {shape('M51 30H61V41H72V51H61V62H51V51H40V41H51Z', '#eaffff', 3)}
      </g>
    ),
    import: (
      <g transform="rotate(-9 40 40)">
        {shape('M9 37H24L29 48H53L58 37H71V59Q71 66 64 66H16Q9 66 9 59Z', h)}
        {shape('M33 6H48V24H60L40 43 20 24H33Z')}
      </g>
    ),
    tokens: (
      <g transform="rotate(-8 40 40)">
        {shape('M45 48 52 41 71 61Q75 68 65 70Z', h)}
        <circle cx="34" cy="35" r="26" fill={d} stroke={c} strokeWidth="3" />
        <circle cx="34" cy="31" r="21" fill={h} stroke={g} strokeWidth="8" />
        <path fill={a} d="M34 16 38 27 49 31 38 35 34 46 30 35 19 31 30 27Z" />
      </g>
    ),
    balances: (
      <g transform="skewY(-10) translate(0 6)">
        {[33, 19, 5].map((y, i) => (
          <g key={i} transform={`translate(${i * 22} 0)`}>
            {shape(`M10 ${y}h14V60H10Z`, i === 1 ? h : g)}
            <path d={`M10 ${y}l5-5h14l-5 5Z`} fill={a} />
            <path d={`M24 ${y}l5-5v${60 - y}l-5 5Z`} fill={c} />
          </g>
        ))}
      </g>
    ),
    backup: (
      <g transform="rotate(10 40 40)">
        {shape('M11 16 40 6 69 16V35Q68 56 40 68Q11 55 11 35Z')}
        <path d="M40 12 62 20V35Q62 51 40 61Z" fill={h} />
        <path d="M25 34 36 45 55 25" fill="none" stroke="white" strokeWidth="7" />
      </g>
    ),
    convert: (
      <g transform="rotate(-13 40 40)">
        {shape('M16 10H63V65H16Z')}
        <path d="M22 17H57V30H22Z" fill={d} />
        {[0, 1, 2, 3, 4, 5].map((i) => (
          <rect
            key={i}
            x={23 + 12 * (i % 3)}
            y={36 + Math.floor(i / 3) * 12}
            width="8"
            height="8"
            rx="2"
            fill={i === 5 ? c : 'white'}
          />
        ))}
      </g>
    ),
    receive: (
      <g transform="rotate(9 40 40)">
        {shape('M9 9H69V65H9Z')}
        {[0, 1, 2, 3].map((i) => (
          <rect
            key={i}
            x={19 + 25 * (i % 2)}
            y={17 + 24 * Math.floor(i / 2)}
            width="15"
            height="15"
            stroke={d}
            strokeWidth="5"
            fill="none"
          />
        ))}
      </g>
    ),
    activity: (
      <g transform="rotate(-12 40 40)">
        <circle cx="40" cy="43" r="30" fill={d} />
        <circle cx="40" cy="37" r="29" fill={g} stroke={a} strokeWidth="2" />
        <circle cx="40" cy="37" r="22" fill={h} />
        <path d="M40 20V38L54 45" stroke="white" strokeWidth="5" fill="none" />
      </g>
    ),
  }
  return (
    <svg viewBox="0 0 80 80" className="toolArt" aria-hidden="true" style={{ color: b }}>
      <defs>
        <linearGradient id={id + 'g'} x1=".2" y1="0" x2=".65" y2="1">
          <stop stopColor={a} />
          <stop offset=".4" stopColor={b} />
          <stop offset="1" stopColor={c} />
        </linearGradient>
        <linearGradient id={id + 'h'} x1="0" y1="0" x2="1" y2=".8">
          <stop stopColor={c} />
          <stop offset=".5" stopColor={b} />
          <stop offset="1" stopColor={d} />
        </linearGradient>
      </defs>
      {art[tool]}
    </svg>
  )
}
