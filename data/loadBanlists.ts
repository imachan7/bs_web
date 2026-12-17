// 禁止・制限データ（data/banlist/rev<NN>.json）の読み込み口（サーバー・スクリプト専用）。
// node:fs を使うのでクライアントから import しないこと（data/loadCards.ts と同じ理由）。
// AI戦 Worker は public/src/aiWorker/loadBanlists.ts に差し替えて GET /api/banlist から取る
import * as fs from "node:fs"
import * as path from "node:path"
import type { Banlist } from "../shared/rules/regulation"

const BANLIST_DIR = path.resolve(__dirname, "banlist")

export function loadAllBanlists(): Banlist[] {
    return fs
        .readdirSync(BANLIST_DIR)
        .filter((f) => /^rev\d+\.json$/.test(f))
        .sort()
        .map((file) => JSON.parse(fs.readFileSync(path.join(BANLIST_DIR, file), "utf-8")) as Banlist)
}
