import { memo, useEffect, useRef, useState } from 'react'
import {
  ArrowUpRight,
  ArrowRightLeft,
  ChartNoAxesCombined,
  Command,
  Grid2X2,
  LayoutGrid,
  List,
  Search,
  Star,
  Wallet,
  Wrench,
  X,
} from 'lucide-react'
import { OrbitalArt, ToolArt, type Tool } from './Art'
import { useHub, usePref } from './ui'
import { searchKey } from './model'

const choices = [
  [
    'wallets',
    1,
    'Wallet Manager',
    'Quản lý ví',
    'Organize, group and monitor your wallets.',
    'Sắp xếp, nhóm và theo dõi các ví của bạn.',
  ],
  [
    'send',
    2,
    'Multi Sender',
    'Gửi hàng loạt',
    'Send tokens to multiple addresses at once.',
    'Gửi token đến nhiều địa chỉ cùng lúc.',
  ],
  [
    'swap',
    3,
    'Buy / Sell',
    'Mua / Bán',
    'Trade tokens directly from multiple wallets.',
    'Mua bán token trên nhiều ví cùng lúc.',
  ],
  [
    'collect',
    2,
    'Multi Collect',
    'Gom tài sản',
    'Consolidate funds into a single wallet.',
    'Gom tài sản từ nhiều ví về một địa chỉ.',
  ],
  [
    'generate',
    1,
    'Wallet Generator',
    'Tạo nhiều ví',
    'Generate secure wallets in batches.',
    'Tạo nhiều ví và mã hóa ngay trên thiết bị.',
  ],
  [
    'import',
    1,
    'Import Wallets',
    'Nhập ví',
    'Add keys, recovery phrases or watch-only addresses.',
    'Nhập khóa, cụm từ khôi phục hoặc địa chỉ theo dõi.',
  ],
  [
    'tokens',
    3,
    'Token Explorer',
    'Tìm token',
    'Find trading pairs, liquidity and prices.',
    'Tra cứu cặp giao dịch, thanh khoản và giá.',
  ],
  [
    'balances',
    4,
    'Balance Checker',
    'Kiểm tra số dư',
    'Check native and token balances in bulk.',
    'Tra cứu số dư coin và token hàng loạt.',
  ],
  [
    'backup',
    1,
    'Vault Backup',
    'Sao lưu kho ví',
    'Save an encrypted copy of your wallets.',
    'Tải bản sao lưu ví đã được mã hóa.',
  ],
  [
    'receive',
    2,
    'Receive',
    'Nhận tài sản',
    'Share an address or a wallet QR code.',
    'Chia sẻ địa chỉ hoặc mã QR ví.',
  ],
  [
    'convert',
    4,
    'Unit Converter',
    'Đổi đơn vị',
    'Convert base units without rounding errors.',
    'Đổi đơn vị chính xác đến chữ số cuối.',
  ],
  [
    'activity',
    4,
    'Activity',
    'Hoạt động',
    'Review transactions sent from this browser.',
    'Kiểm tra giao dịch đã gửi từ trình duyệt này.',
  ],
] as const
export const toolName = (id: string, tr: (a: string, b: string) => string) => {
  const row = choices.find((c) => c[0] === id)
  return row ? tr(row[2], row[3]) : ''
}
const Illustration = memo(OrbitalArt)
const Art = memo(ToolArt)
const filters = [LayoutGrid, Wallet, ArrowRightLeft, ChartNoAxesCombined, Wrench]
export default function Home() {
  const { tr, open } = useHub()
  const [category, setCategory] = useState(0),
    [query, search] = useState('')
  const [stars, star] = usePref<Tool[]>('favorites', []),
    [list, setList] = usePref('list', false)
  const input = useRef<HTMLInputElement>(null)
  const labels = [
    tr('All tools', 'Tất cả'),
    tr('Wallet', 'Ví'),
    tr('Transfer', 'Chuyển tiền'),
    tr('Trading', 'Giao dịch'),
    tr('Utilities', 'Tiện ích'),
  ]
  const words = searchKey(query).split(' ')
  const visible = choices.filter(([key, cat, ...terms]) => {
    const names = searchKey([key, ...terms].join(' '))
    return (
      (category === 0 || (category === 5 ? stars.includes(key) : cat === category)) &&
      words.every((word) => names.includes(word))
    )
  })
  useEffect(() => {
    const handle = (e: KeyboardEvent) => {
      if (
        (e.ctrlKey || e.metaKey) &&
        e.key.toLowerCase() === 'k' &&
        !document.querySelector('dialog[open]')
      ) {
        e.preventDefault()
        input.current?.select()
      }
    }
    window.addEventListener('keydown', handle)
    return () => window.removeEventListener('keydown', handle)
  }, [])
  return (
    <main className="home page">
      <section
        className="hero"
        onPointerMove={(e) => {
          if (e.pointerType === 'mouse') {
            const box = e.currentTarget.getBoundingClientRect()
            e.currentTarget.style.setProperty('--dx', ((e.clientX - box.left) / box.width - 0.5) * 20 + 'px')
            e.currentTarget.style.setProperty('--dy', ((e.clientY - box.top) / box.height - 0.5) * 13 + 'px')
          }
        }}
        onPointerLeave={(e) => {
          e.currentTarget.style.setProperty('--dx', '0px')
          e.currentTarget.style.setProperty('--dy', '0px')
        }}
      >
        <div className="heroText">
          <h1>
            {tr('Multichain', 'Bộ công cụ')}
            <br />
            <span>
              {tr('Toolbox', 'Đa chuỗi')}
              <i>_</i>
            </span>
          </h1>
          <p>
            {tr(
              'Manage wallets, move tokens, and trade across chains.',
              'Quản lý ví, chuyển token và giao dịch đa chuỗi.',
            )}
          </p>
          <div className="searchBar">
            <Search size={20} />
            <input
              type="search"
              ref={input}
              placeholder={tr('Search tools...', 'Tìm công cụ...')}
              aria-label={tr('Search tools', 'Tìm công cụ')}
              value={query}
              onChange={(e) => {
                search(e.target.value)
                setCategory(0)
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && visible.length && !e.nativeEvent.isComposing) open(visible[0][0])
                if (e.key === 'Escape') search('')
              }}
            />
            {query ? (
              <button aria-label="Clear" className="icon quiet" onClick={() => search('')}>
                <X size={17} />
              </button>
            ) : (
              <kbd>
                <Command size={13} /> K
              </kbd>
            )}
          </div>
          <div className="quickStart">
            <button className="primary" onClick={() => open('swap')}>
              <ChartNoAxesCombined size={17} />
              {tr('Trade tokens', 'Mua / Bán token')}
            </button>
            <button className="secondary" onClick={() => open('wallets')}>
              <Wallet size={17} />
              {tr('My wallets', 'Ví của tôi')}
            </button>
          </div>
        </div>
        <div className="artWrap">
          <Illustration />
        </div>
      </section>
      <section aria-label={tr('Tools', 'Công cụ')} className="catalog">
        <div className="filterRow">
          <div className="filters">
            {filters.map((Icon, i) => (
              <button
                key={i}
                aria-pressed={category === i}
                onClick={() => {
                  setCategory(i)
                  search('')
                }}
              >
                <Icon size={17} />
                {labels[i]}
              </button>
            ))}
          </div>
          <div className="layouts">
            <button
              className="fav"
              aria-pressed={category === 5}
              onClick={() => {
                setCategory(category === 5 ? 0 : 5)
                search('')
              }}
              title={tr('Favorites', 'Yêu thích')}
            >
              <Star size={17} fill={category === 5 ? 'currentColor' : 'none'} />
              <span>{tr('Favorites', 'Yêu thích')}</span>
            </button>
            <div className="seg">
              <button
                aria-label={tr('Grid view', 'Xem dạng lưới')}
                aria-pressed={!list}
                onClick={() => setList(false)}
              >
                <Grid2X2 size={17} />
              </button>
              <button
                aria-label={tr('List view', 'Xem danh sách')}
                aria-pressed={list}
                onClick={() => setList(true)}
              >
                <List size={19} />
              </button>
            </div>
          </div>
        </div>
        <div className={'cards' + (list ? ' list' : '')} key={category + String(list)}>
          {visible.map(([key, , en, vi, de, dv], i) => {
            const saved = stars.includes(key)
            return (
              <article
                className="card"
                key={key}
                style={{ animationDelay: `${Math.min(i * 35, 200)}ms` }}
                onPointerMove={(e) => {
                  const box = e.currentTarget.getBoundingClientRect()
                  e.currentTarget.style.setProperty('--x', e.clientX - box.x + 'px')
                  e.currentTarget.style.setProperty('--y', e.clientY - box.y + 'px')
                }}
              >
                <button className="launch" onClick={() => open(key)}>
                  <Art tool={key} />
                  <span className="cardText">
                    <strong>{tr(en, vi)}</strong>
                    <span>{tr(de, dv)}</span>
                  </span>
                  <ArrowUpRight className="go" size={19} />
                </button>
                <button
                  className="star icon"
                  aria-pressed={saved}
                  aria-label={`${tr('Favorite', 'Yêu thích')} ${tr(en, vi)}`}
                  title={
                    saved
                      ? tr('Remove from favorites', 'Bỏ yêu thích')
                      : tr('Add to favorites', 'Thêm vào yêu thích')
                  }
                  onClick={() => star(saved ? stars.filter((x) => x !== key) : [...stars, key])}
                >
                  <Star size={17} fill={saved ? 'currentColor' : 'none'} />
                </button>
              </article>
            )
          })}
        </div>
        {!visible.length && (
          <div className="empty">
            {category === 5 ? <Star /> : <Search />}
            <h3>
              {category === 5
                ? tr('No favorites yet', 'Chưa có mục yêu thích')
                : tr('No matching tools', 'Không tìm thấy công cụ')}
            </h3>
            <p>
              {category === 5
                ? tr(
                    'Select the star on any tool to keep it here.',
                    'Bấm vào dấu sao để lưu công cụ tại đây.',
                  )
                : tr('Try “wallet”, “token” or “send”.', 'Thử “ví”, “token” hoặc “gửi”.')}
            </p>
            <button
              className="secondary"
              onClick={() => {
                search('')
                setCategory(0)
              }}
            >
              {labels[0]}
            </button>
          </div>
        )}
      </section>
    </main>
  )
}
