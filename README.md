<p align="center">
  <img src="docs/cover.png" width="100%" alt="4dev Remake — Multi-wallet trading for Solana and EVM">
</p>

<h1 align="center">4dev Remake</h1>

<p align="center">
  <strong>See what every wallet holds. Choose which wallets trade. Review each transaction before signing.</strong>
  <br>
  A browser-based dashboard for Solana and EVM with an encrypted local vault.
</p>

<p align="center">
  <a href="#quick-start">Quick start</a> &nbsp;·&nbsp;
  <a href="#wallet-grid">Wallet grid</a> &nbsp;·&nbsp;
  <a href="#trading">Trading</a> &nbsp;·&nbsp;
  <a href="#mobile">Mobile</a> &nbsp;·&nbsp;
  <a href="#networks">Networks</a> &nbsp;·&nbsp;
  <a href="#security">Security</a>
</p>

|  **2,000** wallets  |     **150** wallets      |  **20** wallets  |  **6** networks   |
| :-----------------: | :----------------------: | :--------------: | :---------------: |
| Per encrypted vault | Per import or generation | Per trade review | With direct swaps |

## Wallet grid

**Wallet 8 holds 90.22 CAKE and zero BNB.** It has tokens to sell but no native coin to pay for gas. Choose **Has token, no BNB** to find every wallet in that position, even across thousands of addresses.

[![BNB Chain trading dashboard with 2,000 wallets, separate BNB and CAKE columns, and three selected wallets next to a buy order](docs/balances-trade.png)](docs/balances-trade.png)

<p align="center"><sub>Actual app screenshots with test wallets, simulated balances and sample market data. Select any image to view it at full size.</sub></p>

| [**Balances**](docs/balances-wallets.png)                                                                                                        | [**Extra dense**](docs/balances-dense.png)                                                                                     |
| :----------------------------------------------------------------------------------------------------------------------------------------------- | :----------------------------------------------------------------------------------------------------------------------------- |
| [![Wallet table with sortable BNB and CAKE balances, selected totals and filtered totals](docs/balances-wallets.png)](docs/balances-wallets.png) | [![Expanded grid showing 110 complete wallet cards with both balances](docs/balances-dense.png)](docs/balances-dense.png)      |
| Sort by either asset. Compare totals for the selected wallets with totals for the entire filtered group.                                         | Expand the grid to scan more wallets. Hold `Shift` and click to select a range, then open **Selected** to check the whole set. |

- **Read both balances.** Green shows the native coin and purple shows the selected token. `0` means a confirmed zero balance. `—` means data is unavailable. Hover over a value or open `⋮` for the full amount.
- **Control what the RPC sees.** **Fetch balances** queries all wallets matching the grid filters, including those outside the viewport. To limit the request to your selection, open **Selected** first.
- **Keep your place.** Switch directly between **Wallets** and **Trade** without losing the latest balances. Change tokens to update the token column while retaining the native balance.
- **Set the refresh interval.** Choose manual updates or refresh every 15, 30 or 60 seconds. Automatic updates use the last requested set of addresses and pause while the tab is hidden or a dialog is open.

<details>
<summary><strong>How many wallets fit on a laptop screen?</strong></summary>

Measured in Chromium at **1366 × 768** with 2,000 test wallets and both asset balances loaded. Each count includes only fully visible wallets.

| Layout                                | Visible wallets |
| :------------------------------------ | --------------: |
| Wallets · Balances                    |              64 |
| Trade · Balances with order ticket    |              48 |
| Trade · Extra dense with order ticket |              77 |
| Trade · Extra dense, expanded         |             110 |

The grid renders only the rows around the viewport. In the simulated EVM run, 2,000 wallets took 27 Multicall3 batches per asset, plus a token decimals lookup and a network check. Actual RPC latency and provider limits vary.

The grid opens automatically at 10 eligible wallets. Switch between **Balances**, **Detailed**, **Compact** and **Extra dense**, or use **List** for individual wallet actions. Arrow keys move between wallets. `Home` and `End` jump to the first and last wallet.

</details>

## Trading

**One budget, four wallets.** In the example below, **Split total** divides 1.2 SOL equally across four wallets. Each contributes 0.3 SOL before fees. When a budget cannot divide evenly, 4dev distributes the remainder in the smallest units so the inputs still add up to the original budget.

[![Four Solana wallets splitting 1.2 SOL for a JUP purchase, with a candlestick chart and market statistics](docs/market.png)](docs/market.png)

| Order mode          | What you enter       | What each wallet does                                                                        |
| :------------------ | :------------------- | :------------------------------------------------------------------------------------------- |
| Buy · Per wallet    | A native coin amount | Spends the same amount. Three wallets at 0.05 BNB each spend 0.15 BNB in total, before fees. |
| Buy · Split total   | One budget           | Contributes its share of that budget.                                                        |
| Sell · Percentage   | A percentage         | Sells that share of its own balance, rounded down to whole base units.                       |
| Sell · Fixed amount | A token amount       | Sells the specified quantity from each wallet.                                               |

1. **Check the token.** Press `⌘ K` or `Ctrl K` to search by symbol or paste a contract or mint address. Verify the full address and network before proceeding.
2. **Simulate the order.** Select up to 20 signing wallets, set slippage from 0.01% to 10%, and review each input, minimum output and fee. Expired quotes require a fresh simulation.
3. **Confirm and track.** Sign only after reviewing the transactions. Each transaction is submitted independently. If a result is `unknown`, check the hash in **Activity** and on the explorer before retrying.

> [!NOTE]
> An ERC-20 sale may require a separate allowance approval or a reset to zero first. Wait for confirmation and review the sale again. Approval alone does not submit the sale.

## Mobile

<p align="center">
  <a href="docs/toolbox-phone.png"><img src="docs/toolbox-phone.png" width="31%" alt="Mobile toolbox with search, shortcuts and favorites"></a>&nbsp;
  <a href="docs/balances-phone.png"><img src="docs/balances-phone.png" width="31%" alt="Mobile wallet selection with BNB and CAKE balances"></a>&nbsp;
  <a href="docs/order-phone.png"><img src="docs/order-phone.png" width="31%" alt="Mobile order ticket showing a 1.2 SOL budget across four wallets"></a>
</p>

<p align="center"><sub>Find a tool &nbsp; · &nbsp; Select wallets by balance &nbsp; · &nbsp; Review the order total</sub></p>

<details>
<summary><strong>Explore all 12 tools</strong></summary>

[![4dev home screen with twelve searchable tools and category filters](docs/toolbox.png)](docs/toolbox.png)

| Category  | Tools                                                          |
| :-------- | :------------------------------------------------------------- |
| Wallet    | Wallet Manager, Wallet Generator, Import Wallets, Vault Backup |
| Transfer  | Multi Sender, Multi Collect, Receive                           |
| Trading   | Buy / Sell, Token Explorer                                     |
| Utilities | Balance Checker, Unit Converter, Activity                      |

Press `⌘ K` or `Ctrl K` on the home screen to search the catalog. Star frequently used tools to keep them in Favorites.

</details>

## Quick start

Use **Node.js 22.12+**, npm and a modern browser with IndexedDB, Web Crypto and Web Workers. Solana signing also requires Ed25519 support.

```sh
git clone https://github.com/noweieth/4dev-remake.git
cd 4dev-remake
npm ci
npm start
```

Open **[127.0.0.1:4173](http://127.0.0.1:4173/)** and choose **Create vault**. To try the grid with public addresses, use **Import → Watch only**. Choose a network and token, then select **Fetch balances**. Watch-only wallets cannot sign or trade.

> [!IMPORTANT]
> The vault belongs to a specific browser profile and origin. `localhost:4173` and `127.0.0.1:4173` have separate storage. Save an encrypted `.4dev` backup offline and test recovery in a clean browser profile before clearing site data or moving to another origin. There is no password reset service.

## Networks

| Network                             | Direct swap route             | Assets                                                 |
| :---------------------------------- | :---------------------------- | :----------------------------------------------------- |
| Solana                              | Raydium AMM v4 or CPMM        | SOL ↔ classic SPL through the associated token account |
| BNB Chain                           | PancakeSwap V2                | BNB ↔ ERC-20 via WBNB                                  |
| Ethereum, Base, Arbitrum, Robinhood | Uniswap V2-compatible routers | Native coin ↔ ERC-20 via wrapped native coin           |

Swaps require a supported direct pool. Token-2022, CLMM and Pump.fun routes are unsupported. The GMGN route is disabled following a router implementation change. Sepolia and Solana Devnet are available for test transfers.

Market charts are indicative and may show a different pool. The swap quote comes from the router or the Raydium simulation.

## Security

**Private keys stay in the browser.** The app runs as a static frontend. A dedicated Web Worker manages the vault and signs transactions locally. Network providers still see public queries and signed transactions.

| Boundary     | What happens                                                                                                                                                    |
| :----------- | :-------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Local vault  | IndexedDB stores AES-256-GCM ciphertext. Each secret is encrypted separately. A key derived with PBKDF2-SHA256 at 600,000 iterations wraps a random master key. |
| RPC provider | Receives queried public addresses, simulation requests and signed transactions. Balance reads use batches of up to 100 Solana or 75 EVM addresses.              |
| Market data  | DexScreener, GeckoTerminal and Raydium receive public token or pool queries.                                                                                    |
| Preferences  | Layout settings and the last token address are saved in local storage. A custom RPC endpoint lives in the current tab's memory.                                 |

<details>
<summary><strong>Import, backup and recovery</strong></summary>

- Use a unique password of at least 12 characters. Keep your backup and password in separate places. Losing either can make recovery impossible.
- EVM wallets share an address across EVM chains. English BIP39 imports use `m/44'/60'/0'/0/i` for EVM and `m/44'/501'/i'/0'` for Solana, without an extra passphrase. Verify derived addresses against the original wallet.
- Choose **Wallets → Backup** after changing the password or adding or removing wallets. Earlier backups can still contain removed keys and use their original password.
- Restore a `.4dev` file in a clean browser profile. Restore will not overwrite an existing vault. The `4dev-v1` format is independent of earlier 4dev storage. Keep the original backup until you verify recovery.
- **Retry** repeats the previous balance request. **Refresh** queries the current filters. **Hide** clears the result and stops updates. Locking the vault, changing networks or RPCs, or leaving Wallets and Trade ends the session.

</details>

> [!WARNING]
> This project has not undergone an independent security audit or live mainnet execution testing. Use dedicated test wallets. Local encryption cannot protect an unlocked vault on a compromised device, in a malicious build or from an extension with page access.

## Development

**React 19 · TypeScript · Vite 8 · ethers v6 · Solana Kit · Playwright**

```sh
npx playwright install chromium
npm test
npm audit
```

`npm test` type-checks the project, creates a production build and runs Playwright on port `4181` with isolated profiles, generated wallets and mocked RPC calls. The suite covers balance precision, 2,000-wallet selection, backup recovery and transaction encoding.

- `npm run dev` starts Vite on port `4173`. Stop the local preview first.
- `npm run build` writes static assets to `dist/`. For hosting, use a dedicated HTTPS origin, apply the [security headers](public/_headers) and avoid third-party scripts.

[Wallet grid](src/WalletMatrix.tsx) · [Balance queries](src/Balances.tsx) · [Order sizing](src/order.ts) · [Vault worker](src/vault.worker.ts) · [Tests](tests/flows.spec.ts)
