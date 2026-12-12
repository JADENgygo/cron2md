# cron2md の開発ガイド

## ローカルでの実行と検証

```sh
npm ci
npx tsx src/index.ts crontab.txt
npm run typecheck
npm test
npm run lint
npm run format:check
npm run lint:docs
npm run build
```

GitHub 経由の実行にはビルド済みの `dist/index.js` を使用します。変更時は再ビルドして成果物もコミットしてください。

コードを整形するには `npm run format` を実行します。CI では TypeScript の型チェック、Biome のリントと整形チェック、textlint による文書の検査、Vitest のテストを実行します。
CI はビルド後に配布用の `dist/index.js` を Node.js 24.0.0 と 26.0.0 でテストします。
対応系列のサポート終了日は毎週月曜の日本時間 9:15 に確認します。終了まで残り60日以下の系列ごとに Issue を作成します。

## 開発版の仕様

範囲を開始値から終了値の順に指定します。月名と曜日名も同様です。Cronie の規則に従い、曜日の範囲の終点にある日曜は `7` として扱えるため、`FRI-SUN` も使用できます。
刻み幅は `*/10` や `5-55/10` のように、ワイルドカードまたは範囲に指定します。

### 環境変数を途中で定義する場合

この例は開発版の出力です。

ジョブの後に環境変数を定義すると、番号付きのグループ見出しで表を区切ります。連続する定義は同じ表にまとめます。
各グループには、前のグループから引き継いだ値も含めて、その時点で有効な環境変数を表示します。同じ変数を再定義した場合は最後の値を表示します。
有効なジョブと無効なジョブには、それぞれ通し番号を付けます。

```text
SHELL=/bin/sh
MAILTO=team1
@daily echo one
MAILTO=team2
@daily echo two
```

この例では、`echo one` の通知先は `team1`、`echo two` の通知先は `team2` です。
次のグループでも、再定義していない `SHELL` は `/bin/sh` のままです。

<table>
<tr><th>Markdown</th><th>プレビュー</th></tr>
<tr>
<td valign="top">

```markdown
# Crontab

## グループ 1

### 環境変数

| 変数名 | 値 |
| --- | --- |
| `SHELL` | `/bin/sh` |
| `MAILTO` | `team1` |

### ジョブ一覧

| No. | 説明 | スケジュール | コマンド |
| ---: | --- | --- | --- |
| 1 |  | `@daily` | `echo one` |

## グループ 2

### 環境変数

| 変数名 | 値 |
| --- | --- |
| `SHELL` | `/bin/sh` |
| `MAILTO` | `team2` |

### ジョブ一覧

| No. | 説明 | スケジュール | コマンド |
| ---: | --- | --- | --- |
| 2 |  | `@daily` | `echo two` |
```

</td>
<td valign="top">

# Crontab

## グループ 1

### 環境変数

| 変数名 | 値 |
| --- | --- |
| `SHELL` | `/bin/sh` |
| `MAILTO` | `team1` |

### ジョブ一覧

| No. | 説明 | スケジュール | コマンド |
| ---: | --- | --- | --- |
| 1 |  | `@daily` | `echo one` |

## グループ 2

### 環境変数

| 変数名 | 値 |
| --- | --- |
| `SHELL` | `/bin/sh` |
| `MAILTO` | `team2` |

### ジョブ一覧

| No. | 説明 | スケジュール | コマンド |
| ---: | --- | --- | --- |
| 2 |  | `@daily` | `echo two` |

</td>
</tr>
</table>
