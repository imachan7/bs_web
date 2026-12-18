// smoke パート1567（#1529 PR3：起動条件12軸の判定を shared の1関数に寄せたこと。
// 以前クライアントが見ていなかった7軸が、サーバーと同じ関数で判定される）
import { assert, createGame, createInstance, getCard, refreshLevelAsOverrides, runTurnStart } from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import { activatedConditionDenial } from "../../shared/rules/activatedCondition"

const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・系統「地竜」・チームなし）
const TEAM = "BS26-035" // ［歌姫令嬢］グリーフィア・ダルク（チーム「シャイニーハーツ」・系統「詩姫」「衣装」）

assert(getCard(VANILLA).name === "ロクケラトプス" && getCard(VANILLA).family.includes("地竜"), "VANILLAは系統「地竜」")
assert(getCard(TEAM).name === "［歌姫令嬢］グリーフィア・ダルク" && (getCard(TEAM).team ?? []).includes("シャイニーハーツ"), "TEAMはチーム「シャイニーハーツ」")

function game(seed: string): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "purple" })
    runTurnStart(s)
    s.turn = 3
    return s
}

function put(s: GameState, pid: PlayerId, cardId: string, cores = 1): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

console.log("=== 1. ownAllHaveTeam / ownAllHaveFamily / ownTeamAtLeast ===")
{
    const s = game("1567-team")
    const me = put(s, "p1", TEAM)
    assert(activatedConditionDenial(s, "p1", me, me, { ownAllHaveTeam: "シャイニーハーツ" }) === null, "全員シャイニーハーツなら成立")
    assert(activatedConditionDenial(s, "p1", me, me, { ownAllHaveFamily: "詩姫" }) === null, "全員「詩姫」なら成立")
    assert(activatedConditionDenial(s, "p1", me, me, { ownTeamAtLeast: { team: "シャイニーハーツ", count: 1 } }) === null, "シャイニーハーツ1体以上で成立")
    put(s, "p1", VANILLA)
    assert(activatedConditionDenial(s, "p1", me, me, { ownAllHaveTeam: "シャイニーハーツ" }) !== null, "チームなしが混ざると不成立")
    assert(activatedConditionDenial(s, "p1", me, me, { ownAllHaveFamily: "詩姫" }) !== null, "「詩姫」でないものが混ざると不成立")
    assert(activatedConditionDenial(s, "p1", me, me, { ownTeamAtLeast: { team: "シャイニーハーツ", count: 2 } }) !== null, "シャイニーハーツ2体未満は不成立")
}

console.log("=== 2. selfRested / summonedBy / selfHasSoulCore ===")
{
    const s = game("1567-self")
    const me = put(s, "p1", VANILLA)
    assert(activatedConditionDenial(s, "p1", me, me, { selfRested: true }) !== null, "回復状態では selfRested 不成立")
    me.isRested = true
    assert(activatedConditionDenial(s, "p1", me, me, { selfRested: true }) === null, "疲労状態では selfRested 成立")
    assert(activatedConditionDenial(s, "p1", me, me, { summonedBy: "test-route" }) !== null, "召喚経路が違えば summonedBy 不成立")
    me.summonedBy = "test-route"
    assert(activatedConditionDenial(s, "p1", me, me, { summonedBy: "test-route" }) === null, "召喚経路が合えば summonedBy 成立")
    assert(activatedConditionDenial(s, "p1", me, me, { selfHasSoulCore: true }) !== null, "ソウルコアが無ければ selfHasSoulCore 不成立")
    me.soulCoreOn = true
    assert(activatedConditionDenial(s, "p1", me, me, { selfHasSoulCore: true }) === null, "ソウルコアが置かれていれば selfHasSoulCore 成立")
}

console.log("=== 3. ownKeishoExcludedTeamAtLeast（材料は Board.keishoExcludedCardIds） ===")
{
    const s = game("1567-keisho")
    const me = put(s, "p1", VANILLA)
    assert(activatedConditionDenial(s, "p1", me, me, { ownKeishoExcludedTeamAtLeast: { team: "シャイニーハーツ", count: 1 } }) !== null, "除外カードが無ければ不成立")
    s.keishoExcludedCardIds = [TEAM]
    assert(activatedConditionDenial(s, "p1", me, me, { ownKeishoExcludedTeamAtLeast: { team: "シャイニーハーツ", count: 1 } }) === null, "除外にシャイニーハーツが1枚あれば成立")
    assert(activatedConditionDenial(s, "p1", me, me, { ownKeishoExcludedTeamAtLeast: { team: "シャイニーハーツ", count: 2 } }) !== null, "2枚未満は不成立")
}

console.log("すべてのチェックに合格しました 🎉（part1567）")
