# cron2md

crontab を GitHub Flavored Markdown の表に変換します。

## 使い方

対応する Node.js は 24 系と 26 系です。

この README の実行例は `v0.2.0` 用です。[変更履歴](CHANGELOG.md)と[対応する書式の詳細](CONTRIBUTING.md#対応する書式と出力の仕様)を参照してください。

テキストファイルを変換して表示します。

```sh
npx 'https://github.com/JADENgygo/cron2md#v0.2.0' crontab.txt
```

現在のユーザーの crontab を Markdown ファイルに保存します。

```sh
crontab -l | npx 'https://github.com/JADENgygo/cron2md#v0.2.0' --output crontab.md
```

> `crontab -l` が失敗しても、既存の `crontab.md` が上書きされる場合があります。

システムの crontab を変換して表示します。

```sh
npx 'https://github.com/JADENgygo/cron2md#v0.2.0' --system /etc/crontab
```

ファイルを省略するか `-` を指定すると標準入力を読み込みます。
`--system` はスケジュールの直後にユーザー名がある形式用です。`--help` で使い方を表示します。

Cronie・Vixie 系の5フィールド形式と、`@daily` や `@reboot` などの特殊形式を扱います。Cronie のランダム指定と行頭のログ抑制指定にも対応します。各 cron 実装での実行可否は検証しません。

ジョブ直前の連続したコメントを説明に使います。空行で区切ったコメントは出力しません。コメントアウトされたジョブは別の表にまとめます。環境変数の定義はコードブロックに原文で表示し、空白、引用符、重複する定義を保持します。
ジョブの書式に見えるコメントを解析できない場合は、説明の区切りとして扱います。未対応の `@` 指定は、実行ファイルの絶対パスや `./` などで始まるパスが続く場合に該当します。

解析できない行は標準エラーに行番号と理由を出してスキップします（終了コード 0）。引数、読み込み、保存のエラーは終了コード 1 です。

コマンドは実行しません。

### ファイルに保存する

`--output FILE` で保存先を指定すると、変換が完了してからファイルを更新します。

```sh
npx 'https://github.com/JADENgygo/cron2md#v0.2.0' --strict --output crontab.md crontab.txt
```

入力の読み込みや保存に失敗した場合と、`--strict` で解析警告がある場合は、既存の保存先を変更せず終了コード 1 を返します。
`--strict` を省略すると、警告があっても正常な行を変換して保存します。空入力も正常な入力として扱います。
保存先の親ディレクトリは事前に作成してください。入力と同じファイルや、シンボリックリンクには保存できません。

`--output` を省略するか `--output -` を指定すると標準出力に表示します。
ファイルに保存する場合は標準出力に何も表示せず、警告やエラーは標準エラーに表示します。
アクセス権や保存先の制約は[ファイル保存の詳細](CONTRIBUTING.md#ファイルに保存する)を参照してください。

### 環境変数の値を伏せる

`--mask` を指定すると、空の値も含めて環境変数の値をすべて `［非表示］` に置き換えます。省略すると元の値を表示します。

```sh
npx 'https://github.com/JADENgygo/cron2md#v0.2.0' --mask crontab.txt
```

変数名、コマンド、説明はそのまま表示します。コマンドや説明に秘密情報が含まれていないか、共有前に確認してください。

### 有効なジョブだけを表示する

`--active-only` を指定すると、無効なジョブの表を省略します。環境変数は定義順に表示します。
有効なジョブが0件の場合は、空のジョブ一覧を表示します。

```sh
npx 'https://github.com/JADENgygo/cron2md#v0.2.0' --active-only crontab.txt
```

### スケジュールに日本語の説明を添える

`--describe` を指定すると、スケジュール欄に元の式と日本語の説明を表示します。

```sh
npx 'https://github.com/JADENgygo/cron2md#v0.2.0' --describe crontab.txt
```

毎日・毎時の指定、曜日の範囲、複数の時刻、刻み幅、`@daily` などの特殊スケジュールに対応します。日付と曜日の組み合わせは Cronie の規則で説明します。
説明を生成できない場合は元の式を表示します。

### 解析警告を失敗として扱う

`--strict` を指定すると、解析警告が1件でもある場合に、すべての警告を標準エラーに表示します。Markdown は出力せず、終了コード 1 を返します。警告がなければ通常どおり変換します。

```sh
npx 'https://github.com/JADENgygo/cron2md#v0.2.0' --strict crontab.txt
```

> `>` で既存のファイルにリダイレクトすると、変換が失敗してもファイルは空になります。変換の失敗時に保存先を保持するには `--output` を使用してください。

### タイトルを指定する

`--title TEXT` で Markdown の先頭見出しを指定できます。省略した場合は `Crontab` と表示します。

```sh
npx 'https://github.com/JADENgygo/cron2md#v0.2.0' --title '本番サーバーの定期処理' crontab.txt
```

タイトルの前後の空白は取り除きます。空の値、空白だけの値、改行を含む値はエラーになります。Markdown 記号は文字として表示します。URL は閲覧環境によって自動でリンクになることがあります。

## 変換例

### 入力サンプル

次の内容を `crontab.txt` に保存します。

```text
SHELL=/bin/bash

# 毎日午前2時にバックアップ
0 2 * * * /opt/scripts/backup.sh

# 起動時にキャッシュを作成
@reboot /opt/scripts/cache.sh

# 週次レポート
# 0 9 * * MON /opt/scripts/report.sh
```

### 出力サンプル

「使い方」の最初のコマンドを実行すると、次の Markdown が標準出力に表示されます。

<table>
<tr><th>Markdown</th><th>プレビュー</th></tr>
<tr>
<td valign="top">

````markdown
# Crontab

## 環境変数

```text
SHELL=/bin/bash
```

## ジョブ一覧

| No. | 説明 | スケジュール | コマンド |
| ---: | --- | --- | --- |
| 1 | 毎日午前2時にバックアップ | `0 2 * * *` | `/opt/scripts/backup.sh` |
| 2 | 起動時にキャッシュを作成 | `@reboot` | `/opt/scripts/cache.sh` |

## 無効なジョブ

| No. | 説明 | スケジュール | コマンド |
| ---: | --- | --- | --- |
| 1 | 週次レポート | `0 9 * * MON` | `/opt/scripts/report.sh` |
````

</td>
<td valign="top">

# Crontab

## 環境変数

```text
SHELL=/bin/bash
```

## ジョブ一覧

| No. | 説明 | スケジュール | コマンド |
| ---: | --- | --- | --- |
| 1 | 毎日午前2時にバックアップ | `0 2 * * *` | `/opt/scripts/backup.sh` |
| 2 | 起動時にキャッシュを作成 | `@reboot` | `/opt/scripts/cache.sh` |

## 無効なジョブ

| No. | 説明 | スケジュール | コマンド |
| ---: | --- | --- | --- |
| 1 | 週次レポート | `0 9 * * MON` | `/opt/scripts/report.sh` |

</td>
</tr>
</table>

### 環境変数を途中で定義する場合

ジョブの後に環境変数を定義すると、番号付きのグループ見出しで区切ります。連続する定義は同じコードブロックにまとめます。
各グループには、その位置で定義した変数だけを表示します。有効なジョブと無効なジョブには、それぞれ通し番号を付けます。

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

````markdown
# Crontab

## グループ 1

### 環境変数

```text
SHELL=/bin/sh
MAILTO=team1
```

### ジョブ一覧

| No. | 説明 | スケジュール | コマンド |
| ---: | --- | --- | --- |
| 1 |  | `@daily` | `echo one` |

## グループ 2

### 環境変数

```text
MAILTO=team2
```

### ジョブ一覧

| No. | 説明 | スケジュール | コマンド |
| ---: | --- | --- | --- |
| 2 |  | `@daily` | `echo two` |
````

</td>
<td valign="top">

# Crontab

## グループ 1

### 環境変数

```text
SHELL=/bin/sh
MAILTO=team1
```

### ジョブ一覧

| No. | 説明 | スケジュール | コマンド |
| ---: | --- | --- | --- |
| 1 |  | `@daily` | `echo one` |

## グループ 2

### 環境変数

```text
MAILTO=team2
```

### ジョブ一覧

| No. | 説明 | スケジュール | コマンド |
| ---: | --- | --- | --- |
| 2 |  | `@daily` | `echo two` |

</td>
</tr>
</table>

[開発への参加ガイド](CONTRIBUTING.md)
