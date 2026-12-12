# ADR 001 crontab の変換と CLI 配布

採用済み。

開発時は TypeScript を直接実行し、利用者は GitHub URL を指定して起動できるようにする。

- ESNext と Bundler 解決を使い、tsx で src/index.ts を実行する。型検査は tsc で行う。
- esbuild で生成した dist/index.js を Git 管理し、npm の bin に指定する。利用者側のビルドが不要になる。ソース変更時は再ビルドして成果物も更新する。
- 入出力、解析、Markdown 生成を分離する。コマンドは文字列として扱い、実行しない。
- ユーザー名とコマンドの先頭語は区別できないため、システム形式は --system で指定する。
- Markdown は標準出力、診断は標準エラーに出す。解析できない行があっても残りの変換を続ける。

main への push とプルリクエスト時に、GitHub Actions で dist/index.js の追跡状態と再ビルド結果の一致を検証する。
