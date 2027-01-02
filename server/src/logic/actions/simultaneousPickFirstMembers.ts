// 「先に対象を全部決めて、まとめて解決する」同時効果の組の列挙（純粋な形の判定だけ）。
// ハンドラ（simultaneousPickFirst.ts）と validate-cards の findBadSimultaneous が同じ形を見る。
// 組を増やすときはここに1つ足し、ハンドラの候補・解決順も同じ表で決める。
import type { EffectAction } from "../../type"

type SimultaneousAction = Extract<EffectAction, { type: "simultaneous" }>
export type DrawAction = Extract<EffectAction, { type: "draw" }>
export type DestroyGrandwalkerAction = Extract<EffectAction, { type: "destroyGrandwalker"; count: number }>
export type RemoveOneAction = Extract<EffectAction, { type: "removeOneOfAnyType" }>
export type TakeGrandwalkerCoresAction = Extract<EffectAction, { type: "takeGrandwalkerCores" }>
export type TimedEffectAction = Extract<EffectAction, { type: "timedEffect" }>

// resolveOrder：指定が全部済んでから解決する順。ドローは破壊より先（BS52-X09）、
// 創界神破壊はデッキ下戻しより先（戻すネクサスが創界神を守っているとき、同時なので
// 破壊できない。先に戻すと守りが消えて破壊できてしまう。SD56-RV010）
export type PickFirstMember =
    | { kind: "draw"; index: number; action: DrawAction; resolveOrder: 0 }
    | { kind: "destroyGrandwalker"; index: number; action: DestroyGrandwalkerAction; resolveOrder: 1 }
    | { kind: "removeAllBraves"; index: number; action: RemoveOneAction; resolveOrder: 1 }
    | { kind: "removeOne"; index: number; action: RemoveOneAction; resolveOrder: 2 }
    | { kind: "takeGrandwalkerCores"; index: number; action: TakeGrandwalkerCoresAction; resolveOrder: 2 }
    | { kind: "timedEffect"; index: number; action: TimedEffectAction; resolveOrder: 3 }

const isDraw = (a: EffectAction): a is DrawAction =>
    a.type === "draw" && typeof a.count === "number" && a.side === undefined && a.countCounter === undefined

const isDestroyGrandwalker = (a: EffectAction): a is DestroyGrandwalkerAction =>
    a.type === "destroyGrandwalker" && typeof a.count === "number"

// 相手のスピリット/アルティメット/ネクサス1つをデッキの下に戻す形だけ（SD56-RV010）
const isRemoveOne = (a: EffectAction): a is RemoveOneAction =>
    a.type === "removeOneOfAnyType" &&
    a.mode === "toDeckBottom" &&
    Array.isArray(a.types) &&
    a.types.length > 0 &&
    a.types.every((t) => t === "spirit" || t === "ultimate" || t === "nexus") &&
    (a.count === undefined || a.count === 1) &&
    a.all !== true &&
    a.countCounter === undefined &&
    a.imajinOnly !== true &&
    a.maxBpFromSelf !== true &&
    a.sameColorAsEventSubject !== true &&
    a.colors === undefined

// 対象を選ばない「このゲームの間〜」の付随効果だけ（SD56-RV010 のトラッシュ無効化）
const isTimedEffect = (a: EffectAction): a is TimedEffectAction =>
    a.type === "timedEffect" &&
    a.duration === "game" &&
    a.count === undefined &&
    a.countCounter === undefined &&
    a.filter === undefined &&
    a.grandwalkerTarget === undefined &&
    a.all !== true &&
    a.target === undefined &&
    Array.isArray(a.content) &&
    a.content.every((c) => c.type === "playerRule")

// C13B-12（CB13-077）：相手のブレイヴすべてをデッキの下に戻す形
const isRemoveAllBraves = (a: EffectAction): a is RemoveOneAction =>
    a.type === "removeOneOfAnyType" &&
    a.mode === "toDeckBottom" &&
    Array.isArray(a.types) &&
    a.types.length === 1 &&
    a.types[0] === "brave" &&
    a.all === true &&
    a.count === undefined &&
    a.countCounter === undefined &&
    a.imajinOnly !== true &&
    a.maxBpFromSelf !== true &&
    a.sameColorAsEventSubject !== true &&
    a.colors === undefined

// C13B-12（CB13-077）：相手の創界神ネクサスすべてのコアをボイドに置く形
const isTakeGrandwalkerCoresEach = (a: EffectAction): a is TakeGrandwalkerCoresAction =>
    a.type === "takeGrandwalkerCores" &&
    a.pick.side === "opponent" &&
    a.share === "each" &&
    a.to === "void" &&
    a.optional !== true &&
    a.upTo !== true

// 書ける組は次の3つだけ：
// 1. draw{count:数}＋destroyGrandwalker{count:数}（ドロー前に破壊対象を指定する。BS52-X09-3・Q29696）
// 2. removeOneOfAnyType{toDeckBottom}＋destroyGrandwalker{count:数}（＋timedEffect{game}）
//    （戻す対象と破壊する創界神を先に両方指定する。SD56-RV010）
// 3. removeOneOfAnyType{toDeckBottom,types:["brave"],all:true}＋takeGrandwalkerCores{opponent,each,void}（C13B-12・CB13-077）
export function pickFirstMembers(action: SimultaneousAction): PickFirstMember[] | null {
    const members: PickFirstMember[] = []
    action.actions.forEach((a, index) => {
        if (isDraw(a)) members.push({ kind: "draw", index, action: a, resolveOrder: 0 })
        else if (isDestroyGrandwalker(a)) members.push({ kind: "destroyGrandwalker", index, action: a, resolveOrder: 1 })
        else if (isRemoveAllBraves(a)) members.push({ kind: "removeAllBraves", index, action: a, resolveOrder: 1 })
        else if (isRemoveOne(a)) members.push({ kind: "removeOne", index, action: a, resolveOrder: 2 })
        else if (isTakeGrandwalkerCoresEach(a)) members.push({ kind: "takeGrandwalkerCores", index, action: a, resolveOrder: 2 })
        else if (isTimedEffect(a)) members.push({ kind: "timedEffect", index, action: a, resolveOrder: 3 })
    })
    if (members.length !== action.actions.length) return null
    const kinds = members.map((m) => m.kind)
    const count = (k: PickFirstMember["kind"]) => kinds.filter((x) => x === k).length
    const isDrawCombo = members.length === 2 && count("draw") === 1 && count("destroyGrandwalker") === 1
    const isReturnCombo =
        (members.length === 2 || members.length === 3) &&
        count("removeOne") === 1 &&
        count("destroyGrandwalker") === 1 &&
        count("timedEffect") === members.length - 2
    const isBraveAndGwCoresCombo =
        members.length === 2 && count("removeAllBraves") === 1 && count("takeGrandwalkerCores") === 1
    return isDrawCombo || isReturnCombo || isBraveAndGwCoresCombo ? members : null
}
