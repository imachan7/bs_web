// smoke パート1962（「【X】を持つ自分のスピリットを最高Lvとして扱う」は、今持っているかで見る。Q20242・Q22494・確定規則2026-09-25）
import { assert, createGame, createInstance, getCard, refreshLevelAsOverrides, runTurnStart } from "./helpers"
import { currentLevel } from "../../shared/rules"

const SENSEN = "BS03-115" // 崩壊する戦線（【粉砕】を持つ自分のスピリットすべてを最高Lvとして扱う）
const VANILLA = "BS01-002" // ロクケラトプス（キーワードなし）
assert(getCard(SENSEN).name === "崩壊する戦線", "崩壊する戦線")

const s = createGame("t1962", { p1: "アキラ", p2: "ユウキ" }, { p1: "blue", p2: "red" })
runTurnStart(s)
s.turn = 3
s.players.p1.field.nexuses.push(createInstance(SENSEN, s.turn, 5))
const plain = createInstance(VANILLA, s.turn, 1)
const granted = createInstance(VANILLA, s.turn, 1)
granted.tempKeywords = ["funsai"]
s.players.p1.field.spirits.push(plain, granted)
refreshLevelAsOverrides(s)
const max = Math.max(...(getCard(VANILLA).levels ?? []).map((l) => l.level))
assert(max > 1, "Lv2以上があるカードで見ている")
assert(currentLevel(plain).level === 1, "【粉砕】を持たないスピリットは Lv1 のまま")
assert(currentLevel(granted).level === max, "【粉砕】を与えられたスピリットは最高Lv")

console.log("すべてのチェックに合格しました 🎉（part1962）")
