# 麻將助手

台灣 16 張麻將：拍照認牌、出牌建議、吃碰判斷、算台。辨識和計算都在手機裡完成，照片不會上傳。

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

## 拍照訣竅

- 整排牌放滿畫面，避免反光和手指遮住。
- 吃碰槓、花牌和手牌之間隔開約半張牌，App 才分得出來。
- 暗槓蓋著的牌認不到，請用「手動點牌 → 暗槓」加入。
- 拍桌面時避開自己的牌，否則會重複計算。

## 修改

- `www/engine.js`：進張、出牌與算台。預設台數在 `RULES`。
- `www/recog.js`：辨識。
- `www/index.html`：畫面。
- 改完執行 `python build.py` 更新離線快取版本，手機下次連網開啟時就會更新。

## 重新訓練

需要 NVIDIA 顯示卡、PyTorch，以及 [Camerash/mahjong-dataset](https://github.com/Camerash/mahjong-dataset)。

```
python train/train_det.py <資料集> det.pt
python train/train_cls.py <資料集> cls.pt
python train/pseudo.py    <資料集> cls.pt extra.npz 總覽.jpg     # 看過總覽圖，把標錯的編號加在最後
python train/train_cls.py <資料集> cls.pt --extra extra.npz --all
python train/export.py det.pt cls.pt www/model
python build.py
```

不加 `--all` 時會保留兩副牌不訓練，用來測準確度。
