// smoke パート1962（「【X】を持つ自分のスピリットを最高Lvとして扱う」は、今持っているかで見る。Q20242・Q22494・確定規則2026-09-25）
import { assert, createGame, createInstance, getCard, refreshLevelAsOverrides, runTurnStart } from "./helpers"
import { currentLevel } from "../../shared/rules"

const SENSEN = "BS03-115" // 崩壊する戦線（【粉砕】を持つ自分のスピリットすべてを最高Lvとして扱う）
const FORT = "SD16-008" // 鉄壁なる巨人城塞（Lv2：系統「闘神」を持つ自分のスピリットすべてに【粉砕】を与える）
const TOSHIN = "BS03-072" // 槍兵のジェフリー（闘神・効果なし）
assert(getCard(SENSEN).name === "崩壊する戦線", "崩壊する戦線")
assert(getCard(FORT).name === "鉄壁なる巨人城塞" && getCard(TOSHIN).name === "槍兵のジェフリー", "カードの確認")

const s = createGame("t1962", { p1: "アキラ", p2: "ユウキ" }, { p1: "blue", p2: "red" })
runTurnStart(s)
s.turn = 3
s.turnPlayer = "p1"
s.phase = "attack"
s.players.p1.field.nexuses.push(createInstance(SENSEN, s.turn, 5))
const spirit = createInstance(TOSHIN, s.turn, 1)
s.players.p1.field.spirits.push(spirit)
refreshLevelAsOverrides(s)
const max = Math.max(...(getCard(TOSHIN).levels ?? []).map((l) => l.level))
assert(max > 1, "Lv2以上があるカードで見ている")
assert(currentLevel(spirit).level === 1, "【粉砕】を持たないスピリットは Lv1 のまま")

s.players.p1.field.nexuses.push(createInstance(FORT, s.turn, 9))
refreshLevelAsOverrides(s)
assert(currentLevel(spirit).level === max, "【粉砕】を与えられたスピリットは最高Lv")

console.log("すべてのチェックに合格しました 🎉（part1962）")
