# 度支 · 量入为出

面向大学生的日常收支记账本。纯前端实现，数据全部存在本机，不联网、不上传、不需要登录服务器。

同时提供两种形态：

- **网页版**：开放这份仓库的根目录即可运行，也可以装成 PWA
- **安卓 APK**：用 WebView 套一层原生壳，把网页打进包里，彻底离线

## 功能

- 记一笔：自然语言输入（如「食堂 15」「兼职收入 300」），按关键词自动归类
- 分类体系：15 类支出 + 5 类收入，带图标与配色
- 统计：月度收支、分类占比、趋势图（`assets/charts.js` 手写绘制，无第三方图表库）
- 多账号：本机支持多个用户名切换，各自独立的账目
- 离线：Service Worker 缓存全部资源

## 目录结构

```
.
├── index.html              网页入口
├── manifest.webmanifest    PWA 清单
├── sw.js                   Service Worker（离线缓存）
├── assets/
│   ├── style.css           样式
│   ├── store.js            数据层（localStorage）
│   ├── charts.js           图表绘制
│   └── app.js              交互逻辑
├── icons/                  应用图标（192 / 512）
├── android/
│   └── app/src/main/
│       ├── AndroidManifest.xml
│       ├── java/com/duzhi/tally/MainActivity.java   WebView 宿主
│       └── res/                                    图标 / 主题 / 应用名
├── tools/
│   └── build.ps1           无 Gradle 的 APK 构建脚本
└── keystore/               本地签名密钥（.gitignore 已排除，不入库）
```

`android/app/src/main/assets/web/` 是构建时从仓库根目录复制过去的，不纳入版本管理。

## 网页版

任意静态服务器都行：

```bash
python -m http.server 8080
# 打开 http://localhost:8080
```

注意：Service Worker 需要 `http://localhost` 或 `https://` 才能注册，直接双击 `index.html` 走 `file://` 时离线缓存不生效（但记账功能本身正常）。

## 构建安卓 APK

仓库里没有 Gradle 工程，`tools/build.ps1` 直接调用 Android SDK 的官方工具链（`aapt2` → `d8` → `zipalign` → `apksigner`），比 Gradle 快得多，也不需要下载几百兆的构建系统。

### 前置依赖

| 依赖 | 版本 | 说明 |
|---|---|---|
| JDK | 17 | 设置 `JAVA_HOME` |
| Android SDK | platform `android-34` + build-tools `34.x` | 设置 `ANDROID_SDK_ROOT` |
| PowerShell | 5.1+ | Windows 自带 |

SDK 只需装这两项，不必装 Android Studio：

```powershell
sdkmanager "platforms;android-34" "build-tools;34.0.0"
```

### 构建

```powershell
$env:JAVA_HOME        = "C:\path\to\jdk-17"
$env:ANDROID_SDK_ROOT = "C:\path\to\android-sdk"
$env:DUZHI_KS_PASS    = "<你的密钥库密码>"

powershell -ExecutionPolicy Bypass -File tools\build.ps1 `
  -Keystore "keystore\duzhi.keystore" `
  -VersionCode 3 -VersionName "1.0.2"
```

产物默认输出到 `dist\duzhi.apk`。

参数：

| 参数 | 说明 |
|---|---|
| `-Keystore` | 密钥库路径，也可用 `DUZHI_KEYSTORE` |
| `-KsAlias` | 密钥别名，默认 `duzhi` |
| `-KsPass` / `-KeyPass` | 密码，可用 `DUZHI_KS_PASS`；`-KeyPass` 省略时复用同一个 |
| `-VersionCode` / `-VersionName` | 覆盖清单里的版本号 |
| `-OutApk` | 输出路径 |
| `-SdkDir` | 覆盖 `ANDROID_SDK_ROOT` |

### 构建踩坑记录

**路径不能含中文。** `aapt2` 是原生程序，按 ANSI 读命令行参数，路径里有中文会直接报 `failed to open directory` 并显示乱码。仓库和 SDK 都放在纯 ASCII 路径下（脚本启动时会自检并报错）。

**升级必须加 `versionCode`。** 安卓按 `versionCode` 判断能否覆盖安装，同号的新包会被拒。忘了加，用户就得卸载重装。

## 签名

APK 的身份由签名密钥决定，与包名一起构成安卓眼里的「同一个应用」。

- 密钥库和密码**不入库**，`.gitignore` 已排除 `*.keystore` / `*.jks` / `keystore/`
- **密钥库一旦丢失，已安装的应用就无法再覆盖升级**——只能卸载重装，本机数据随之清空
- 请自行备份密钥库，并单独保管密码（不要写进仓库）

首次生成密钥库：

```powershell
keytool -genkeypair -keystore keystore\duzhi.keystore -alias duzhi `
  -keyalg RSA -keysize 2048 -validity 10000 `
  -storepass <密码> -keypass <密码> `
  -dname "CN=Duzhi, OU=Personal, O=Duzhi, L=Wuhan, ST=Hubei, C=CN"
```

## 已知限制

- **数据只在本机**：全部存在 `localStorage`，没有云同步。换手机、清应用数据、卸载重装都会丢
- **无导出功能**：目前不能把账目导出成表格，迁移只能靠手抄
- **登录是本地账号**：用户名密码仅用于本机区分用户，不是真正的身份认证，也没有找回密码
- **只适配竖屏**：`AndroidManifest.xml` 里锁定了 `screenOrientation="portrait"`

## 许可

未指定许可证。如果要开源给他人使用，建议补一个（MIT 或 Apache-2.0 均可）；不加许可证时默认保留所有权利，别人不能合法复用。
