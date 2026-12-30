// 効果を発揮できない発生源の継続効果（constraints.ts の、発生源を直接たどる判定）が止まるか
import { assert, createGame, createInstance, runTurnStart } from "./helpers"
import { refreshRestrictionsFor } from "../../shared/rules/constraints"
import { coresToOpponentReserveGoToTrash } from "../../shared/rules/coreRedirect"

console.log("=== 効果が無効になった発生源の継続効果は働かない ===")
{
    const s = createGame("disabled-source", { p1: "A", p2: "B" }, { p1: "red", p2: "purple" })
    runTurnStart(s)
    const put = (cardId: string) => {
        const inst = createInstance(cardId, s.turn, 5)
        s.players.p1.field.spirits.push(inst)
        return inst
    }
    const wise = put("BS42-018") // 智の伝承者ワイズスネーク
    const viper = put("BS01-038") // スケル・バイパー（妖蛇）
    const lock = put("BS11-X04") // 合体していないスピリットは1体しか回復できない
    const redirected = () => coresToOpponentReserveGoToTrash(s, "p2", "spirit", { pid: "p1", inst: viper })
    assert(redirected(), "妖蛇のスピリットの効果で相手のリザーブに置くコアはトラッシュへ")
    assert(refreshRestrictionsFor(s).onlyOneUncombined, "合体していないスピリットは1体しか回復できない")
    wise.timedEffectsDisabled = true
    lock.timedEffectsDisabled = true
    assert(!redirected(), "効果が無効の間は、リザーブのまま")
    assert(!refreshRestrictionsFor(s).onlyOneUncombined, "効果が無効の間は、回復を制限しない")
}

console.log("すべてのチェックに合格しました 🎉（part2264）")
