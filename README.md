# 麻將助手

鏡頭即時認牌、出牌建議、吃碰判斷、算分。右上角切換玩法：

- **台麻**：16 張，算台數。
- **日麻**：四人立直麻將，算番、符與點數，含寶牌、赤五、振聽與鳴牌後的役種限制。沒有三人麻將。

App 會記住上次用的玩法。出牌與吃碰建議都依「估計胡牌率」排序，不看牌型大小；它不判斷會不會放銃。辨識和計算都在手機裡完成，照片不會上傳。

## 裝到 iPhone

兩種版本的功能相同，用的是同一份 `www/`。

### 網頁 App（建議先用這個）

1. GitHub repo 的 Settings → Pages，Source 選 **GitHub Actions**。
2. 推送到 `main`，或在 Actions 手動執行「網頁 App」。
3. iPhone 用 Safari 開啟 `https://ezumi0511-cmd.github.io/Ezumi/`，等右上角出現「離線可用」。
4. 按「分享」→「加入主畫面」，再從主畫面開啟一次。之後沒有網路也能用。

### 原生 App

1. 每次推送到 `main` 會自動編譯。到 GitHub 的 Actions 開啟最新一次「iPhone App」，下載 `MahjongHelper-ipa` 並解壓縮。
2. 在 Windows 安裝 Sideloadly 或 AltStore，iPhone 接上電腦，用自己的 Apple ID 安裝 `MahjongHelper.ipa`。
3. iPhone 開啟「設定 → 隱私權與安全性 → 開發者模式」，並在「一般 → VPN 與裝置管理」信任自己的 Apple ID。

用免費 Apple ID 安裝的 App 每 7 天要重新簽署一次。上架 App Store 或使用 TestFlight 需要 Apple 開發者帳號，每年 99 美元。

## 即時辨識

按「開始即時辨識」，鏡頭會一直看，不用拍照：

1. **手牌**：整排牌放進畫面，認到正確張數就自動鎖定。只收同一排、大小相近的牌；頭像、別人的牌和被畫面切到的牌不算。
2. **出牌**：下方顯示建議打哪張。打出後按「已打出」；如果整排牌都在畫面裡，少一張時會自動記錄。
3. **進牌**：把摸進的牌放進中間的框，或讓整排牌入鏡，認到就直接給下一步建議。
4. **別人打的**：切到這一頁對準那張牌，會說要不要吃、碰、明槓。

### 吃碰槓

- 你吃、碰或明槓後，亮出來的那組和手牌一起在畫面裡，就會自動記下，接著算打哪張。看不到那組或有兩種可能時，會列出按鈕讓你點一下。
- 日麻橫放的牌、疊上去的加槓、兩端蓋著的暗槓都認得。台麻四張全蓋的暗槓，會從手牌少了四張推斷。
- 輪到自己時，有暗槓或加槓可選就會比較「槓」和「不槓」的胡牌率，槓了更高才建議。槓完會等你補牌；補牌自摸會記槓上開花或嶺上開花。
- 吃碰的牌要和手牌隔開一點，和手牌緊貼時可能分不出來。

### 立直（日麻）

- 門前清聽牌時，會比較「立直」和「不立直」的和牌率，並說明打哪張。沒有役時立直通常高很多；已經有役時不立直略高，因為別人比較不會防你。立直的打點較高，但這裡只看和牌率。
- 立直後別人防守的影響是估計值（榮和機會少約一成），不是實戰統計。
- 按「已立直」後只會叫你打剛摸的牌，暗槓也只在聽牌不變時才提示。鏡頭看不出你有沒有宣告立直，自動記錄打牌後可按「我剛才立直了」補上。

- 認錯時點那張牌選正確的，App 會記住它的樣子。
- 牌河和日麻的寶牌指示牌各有一頁。日麻要判斷振聽，要由 App 記錄你打過的牌。
- 日麻赤五靠顏色判斷，燈光偏黃或偏紅時請核對。
- 線上遊戲多半禁止對局中使用輔助工具，請用在自家牌局、練習或覆盤。

## 修改

- `www/engine.js`：進張、胡牌率估計、出牌、吃碰槓與台麻算台。預設台數在 `RULES`。
- `www/riichi.js`：日麻的役種、符數與點數。
- `www/recog.js`：辨識、只留自己的牌、多幀投票；`www/worker.js` 讓它在背景執行。
- `www/live.js`：即時辨識的流程與畫面。
- `www/index.html`、`www/riichi.html`：台麻與日麻畫面；共用的牌面和照片辨識在 `www/ui.js`，樣式在 `www/style.css`。
- 改完執行 `python build.py` 更新離線快取版本，手機下次連網開啟時就會更新。

## 重新訓練

需要 NVIDIA 顯示卡、PyTorch，以及 [Camerash/mahjong-dataset](https://github.com/Camerash/mahjong-dataset)。

```
python train/train_det.py <資料集> det.pt
python train/train_cls.py <資料集> cls.pt
python train/pseudo.py    <資料集> cls.pt extra.npz 總覽.jpg     # 看過總覽圖，把標錯的編號加在最後
python train/train_cls.py <資料集> cls.pt --extra extra.npz --jp 日式牌面 --all
python train/export.py det.pt cls.pt www/model
python build.py
```

`--jp` 是日式牌面資料夾：把 [riichi-mahjong-tiles](https://github.com/FluffyStuff/riichi-mahjong-tiles) 的 SVG 轉成透明背景 PNG，檔名為「類別_序號.png」（類別 0–33，赤五用普通五的類別）。`--init cls.pt` 可從現有模型接著訓練。

不加 `--all` 時會保留兩副牌不訓練，用來測準確度。
