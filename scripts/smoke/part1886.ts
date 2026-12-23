// デプロイ前に開いたページから AI 戦を始めても、新しいプログラムと古いカードデータが混ざらない（#1949）
import { assert } from "./helpers"
import { isStaleWorkerRequest } from "../../server/src/assetVersions"

const versions = new Map([["/dist/aiWorker.js", "aaaaaaaaaaaa"], ["/dist/main.js", "bbbbbbbbbbbb"]])
assert(!isStaleWorkerRequest(versions, "aaaaaaaaaaaa"), "今の版のページには渡す")
assert(isStaleWorkerRequest(versions, "bbbbbbbbbbbb"), "古い版のページには渡さない")
assert(isStaleWorkerRequest(versions, ["aaaaaaaaaaaa", "x"]), "版の指定がおかしい要求にも渡さない")
assert(!isStaleWorkerRequest(new Map(), undefined), "開発中（版を付けない）は渡す")
console.log("すべてのチェックに合格しました 🎉（part1886）")
