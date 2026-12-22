// smoke パート1427（BS33 u15：F33 coreFloorFor アルティメット主体／F34 destroyedByOwnEffect 複数種別・今の系統／F35 pay maxCostOfPaidSource）
import {
    assert,
    createGame,
    createInstance,
    fireSummonTrigger,
    getCard,
    handleAction,
    refreshLevelAsOverrides,
    resolveAction,
    runTurnStart,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import { removeCores } from "../../server/src/logic/removal"
import { costSpendableOn } from "../../server/src/logic/coreGate"
import { moveSoulCore } from "../../server/src/logic/soulCore"

const OTTO = "BS33-051" // 水師オット（青・スピリット・コスト1・獣頭）
const SEIJUUROU = "BS33-054" // 潮武者セイジュウロウ（青・スピリット・コスト4・家臣/獣頭）
const PANTHER = "BS33-055" // シュモクパンサー（青・スピリット・コスト5・異合）
const SASORIZAN = "BS33-056" // サソリザン（青・スピリット・コスト5・異合）
const VANILLA = "BS01-002" // ロクケラトプス（赤・スピリット・コスト1・バニラ）
const JUTO_ULT = "BS25-063" // アルティメット・レーヴェン（青・アルティメット・コスト7・新生/獣頭）
const NON_JUTO_ULT = "BS25-052" // アルティメット・ジークヴルム（赤・アルティメット・コスト6・新生/星竜/竜人）
const KURUKU = "BS02-064" // 音鳥クルーク（黄・スピリット・歌鳥）
const FLAME_DANCE = "BS01-121" // フレイムダンス（赤・マジック・コスト5）
const KAKUJIN5 = "BS01-070" // 月甲モノケイロス（緑・スピリット・コスト5・殻人）
const COST6_SPIRIT = "BS01-071" // 爆進獣ブランボアー（緑・スピリット・コスト6・剣獣）
const COST7_SPIRIT = "BS01-023" // 原始鳥フェニキオス（赤・スピリット・コスト7・空牙）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(OTTO).name === "水師オット" && getCard(OTTO).type === "spirit", "OTTOは水師オット")
    assert(getCard(SEIJUUROU).name === "潮武者セイジュウロウ" && getCard(SEIJUUROU).type === "spirit", "SEIJUUROUは潮武者セイジュウロウ")
    assert(getCard(PANTHER).name === "シュモクパンサー" && getCard(PANTHER).type === "spirit", "PANTHERはシュモクパンサー")
    assert(getCard(SASORIZAN).name === "サソリザン" && getCard(SASORIZAN).type === "spirit", "SASORIZANはサソリザン")
    assert(getCard(VANILLA).name === "ロクケラトプス" && getCard(VANILLA).cost === 1, "VANILLAはコスト1のバニラ")
    assert(getCard(JUTO_ULT).name === "アルティメット・レーヴェン" && getCard(JUTO_ULT).type === "ultimate" && getCard(JUTO_ULT).family.includes("獣頭"), "JUTO_ULTは獣頭のアルティメット")
    assert(getCard(NON_JUTO_ULT).name === "アルティメット・ジークヴルム" && getCard(NON_JUTO_ULT).type === "ultimate" && !getCard(NON_JUTO_ULT).family.includes("獣頭"), "NON_JUTO_ULTは獣頭でないアルティメット")
    assert(getCard(KURUKU).name === "音鳥クルーク" && getCard(KURUKU).family.includes("歌鳥") && !getCard(KURUKU).family.includes("獣頭"), "KURUKUは歌鳥で獣頭でない")
    assert(getCard(FLAME_DANCE).name === "フレイムダンス" && getCard(FLAME_DANCE).type === "magic", "FLAME_DANCEはマジック")
    assert(getCard(KAKUJIN5).name === "月甲モノケイロス" && getCard(KAKUJIN5).cost === 5 && getCard(KAKUJIN5).family.includes("殻人"), "KAKUJIN5はコスト5の殻人")
    assert(getCard(COST6_SPIRIT).name === "爆進獣ブランボアー" && getCard(COST6_SPIRIT).cost === 6, "COST6_SPIRITはコスト6")
    assert(getCard(COST7_SPIRIT).name === "原始鳥フェニキオス" && getCard(COST7_SPIRIT).cost === 7, "COST7_SPIRITはコスト7")
}

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "blue", p2: "red" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.players.p1.reserve = 10
    s.players.p2.reserve = 10
    s.players.p1.deck = Array.from({ length: 40 }, () => VANILLA)
    s.players.p2.deck = Array.from({ length: 40 }, () => VANILLA)
    return s
}

function putSpirit(s: GameState, pid: PlayerId, cardId: string, cores = 1): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function putUltimate(s: GameState, pid: PlayerId, cardId: string, cores = 1): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.ultimates.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

console.log("=== 1. F33 (BS33-051 水師オット): 動く場面（獣頭アルティメット・ソウルコア含む獣頭スピリット） ===")
{
    const s = game("f33-on")
    const otto = putSpirit(s, "p1", OTTO, 1)
    moveSoulCore(s.players.p1, { zone: "instance", instanceId: otto.instanceId }) // コア2（ソウルコア含む）
    const ult = putUltimate(s, "p1", JUTO_ULT, 3)

    const removedUlt = removeCores(s, "p1", ult, 3, { kind: "effect", actorPid: "p2", sourceType: "magic", sourceColors: undefined, sourceInstanceId: undefined, sourceCardId: undefined, extraSourceTypes: undefined, scope: "area" })
    assert(removedUlt === 1 && ult.cores === 2, `獣頭アルティメットは相手効果で2個で止まる (removed=${removedUlt}, cores=${ult.cores})`)

    const removedOtto = removeCores(s, "p1", otto, 2, { kind: "effect", actorPid: "p2", sourceType: "magic", sourceColors: undefined, sourceInstanceId: undefined, sourceCardId: undefined, extraSourceTypes: undefined, scope: "area" })
    assert(removedOtto === 0 && otto.cores === 2, `ソウルコア含むコア2の獣頭スピリットは相手効果で1個も取れない (removed=${removedOtto}, cores=${otto.cores})`)
}

console.log("=== 2. F33 (BS33-051 水師オット): 動かない場面（自分のコスト支払い・非獣頭アルティメット・相手の獣頭） ===")
{
    const s = game("f33-off")
    putSpirit(s, "p1", OTTO, 2)
    const ownJutoUlt = putUltimate(s, "p1", JUTO_ULT, 3)
    const ownNonJutoUlt = putUltimate(s, "p1", NON_JUTO_ULT, 3)
    const oppJuto = putSpirit(s, "p2", SEIJUUROU, 2)

    assert(costSpendableOn(s, "p1", ownJutoUlt) === 3, `自分のコスト支払いでは2個以下にもできる (spendable=${costSpendableOn(s, "p1", ownJutoUlt)})`)

    const removedNonJuto = removeCores(s, "p1", ownNonJutoUlt, 3, { kind: "effect", actorPid: "p2", sourceType: "magic", sourceColors: undefined, sourceInstanceId: undefined, sourceCardId: undefined, extraSourceTypes: undefined, scope: "area" })
    assert(removedNonJuto === 3 && ownNonJutoUlt.cores === 0, `獣頭でない自分のアルティメットは0個まで取れる (removed=${removedNonJuto})`)

    const removedOpp = removeCores(s, "p2", oppJuto, 2, { kind: "effect", actorPid: "p1", sourceType: "magic", sourceColors: undefined, sourceInstanceId: undefined, sourceCardId: undefined, extraSourceTypes: undefined, scope: "area" })
    assert(removedOpp === 2 && oppJuto.cores === 0, `相手の獣頭スピリットは0個まで取れる (removed=${removedOpp})`)
}

console.log("=== 3. F34 (BS33-054 潮武者セイジュウロウ): 動く場面（自身の効果・獣頭アルティメット・付与された獣頭） ===")
{
    // 3a: Lv2 セイジュウロウのアタック時効果で破壊 → 2枚ドロー＋1枚破棄（手札+1）
    const s1 = game("f34-self")
    const sei = putSpirit(s1, "p1", SEIJUUROU, 3) // Lv2
    putSpirit(s1, "p2", VANILLA, 1)
    s1.players.p1.hand = [VANILLA]
    const handBefore1 = s1.players.p1.hand.length
    handleAction(s1, "p1", { type: "nextPhase" }) // main -> attack
    handleAction(s1, "p1", { type: "attack", instanceId: sei.instanceId })
    assert(s1.players.p2.field.spirits.length === 0, "3a: 相手スピリットが破壊される")
    assert(s1.players.p1.hand.length === handBefore1 + 1, `3a: 2枚引いて1枚破棄で手札+1 (${handBefore1} -> ${s1.players.p1.hand.length})`)

    // 3b: 獣頭アルティメットの効果で破壊 → 054-1 が発揮する（sourceTypes の ultimate 側）
    const s2 = game("f34-ult")
    putSpirit(s2, "p1", SEIJUUROU, 1) // Lv1
    const ult = putUltimate(s2, "p1", JUTO_ULT, 1)
    putSpirit(s2, "p2", VANILLA, 1)
    s2.players.p1.hand = [VANILLA]
    s2.phase = "attack"
    const handBefore2 = s2.players.p1.hand.length
    fireSummonTrigger(s2, "p1", ult)
    assert(s2.players.p2.field.spirits.length === 0, "3b: アルティメット効果で相手スピリットが破壊される")
    assert(s2.players.p1.hand.length === handBefore2 + 1, `3b: 獣頭アルティメットの効果破壊でも054-1が発揮 (${handBefore2} -> ${s2.players.p1.hand.length})`)

    // 3c: 系統「獣頭」を付与された（本来は歌鳥のみの）スピリットの効果で破壊 → 今の系統を引数で渡すので発揮する
    const s3 = game("f34-granted")
    putSpirit(s3, "p1", SEIJUUROU, 1)
    const kuruku = putSpirit(s3, "p1", KURUKU, 1)
    resolveAction(s3, "p1", kuruku, { type: "grantFamilyChoiceAll", targetFamily: "歌鳥" }, undefined, undefined, undefined, "獣頭")
    putSpirit(s3, "p2", VANILLA, 1)
    s3.players.p1.hand = [VANILLA]
    s3.phase = "attack"
    const handBefore3 = s3.players.p1.hand.length
    resolveAction(s3, "p1", kuruku, { type: "destroy", count: 1 })
    assert(s3.players.p2.field.spirits.length === 0, "3c: 相手スピリットが破壊される")
    assert(s3.players.p1.hand.length === handBefore3 + 1, `3c: 付与された獣頭スピリットの効果破壊でも054-1が発揮 (${handBefore3} -> ${s3.players.p1.hand.length})`)
}

console.log("=== 4. F34 (BS33-054 潮武者セイジュウロウ): 動かない場面（マジック効果・非獣頭スピリット効果・バトル破壊） ===")
{
    // 4a: 自分のマジックの効果で破壊しても発揮しない
    const s1 = game("f34-magic")
    putSpirit(s1, "p1", SEIJUUROU, 1)
    putSpirit(s1, "p2", VANILLA, 1)
    s1.players.p1.hand = [FLAME_DANCE, VANILLA]
    s1.phase = "attack"
    const handBefore1 = s1.players.p1.hand.length
    resolveAction(s1, "p1", null, { type: "destroy", count: 1 }, undefined, ["red"], "magic", undefined, undefined, FLAME_DANCE)
    assert(s1.players.p2.field.spirits.length === 0, "4a: マジックで破壊される")
    assert(s1.players.p1.hand.length === handBefore1, `4a: マジック破壊では054-1が発揮しない (${handBefore1} -> ${s1.players.p1.hand.length})`)

    // 4b: 獣頭でないスピリットの効果で破壊しても発揮しない
    const s2 = game("f34-nonjuto")
    putSpirit(s2, "p1", SEIJUUROU, 1)
    const panther = putSpirit(s2, "p1", PANTHER, 1)
    putSpirit(s2, "p2", VANILLA, 1)
    s2.players.p1.hand = [VANILLA]
    const handBefore2 = s2.players.p1.hand.length
    handleAction(s2, "p1", { type: "nextPhase" })
    handleAction(s2, "p1", { type: "attack", instanceId: panther.instanceId })
    assert(s2.players.p2.field.spirits.length === 0, "4b: シュモクパンサーで破壊される")
    assert(s2.players.p1.hand.length === handBefore2, `4b: 獣頭でないスピリット破壊では054-1が発揮しない (${handBefore2} -> ${s2.players.p1.hand.length})`)
}

console.log("=== 5. F35 (BS33-056 サソリザン): 動く場面（移し元コスト以下を破壊・消滅しても破壊） ===")
{
    // 5a: コスト5の殻人スピリット（ソウルコア含むコア2）からトラッシュに置き、コスト5の相手スピリットを破壊
    const s1 = game("f35-on")
    const saso = putSpirit(s1, "p1", SASORIZAN, 1)
    const kaku = putSpirit(s1, "p1", KAKUJIN5, 1)
    moveSoulCore(s1.players.p1, { zone: "instance", instanceId: kaku.instanceId }) // コア2（ソウルコア含む）
    putSpirit(s1, "p2", KAKUJIN5, 1) // コスト5の相手スピリット
    handleAction(s1, "p1", { type: "nextPhase" })
    handleAction(s1, "p1", { type: "attack", instanceId: saso.instanceId })
    assert(s1.players.p1.soulCore?.zone === "trash", "5a: ソウルコアがトラッシュに置かれる")
    assert(s1.players.p2.field.spirits.length === 0, "5a: 移し元コスト5以下の相手スピリットが破壊される")

    // 5b: ソウルコア1個しか置かれていない殻人スピリットから置いて消滅する場合も破壊は行う
    const s2 = game("f35-deplete")
    const saso2 = putSpirit(s2, "p1", SASORIZAN, 1)
    const kaku2 = putSpirit(s2, "p1", KAKUJIN5, 0)
    moveSoulCore(s2.players.p1, { zone: "instance", instanceId: kaku2.instanceId }) // ソウルコアのみ（コア1）
    putSpirit(s2, "p2", KAKUJIN5, 1)
    handleAction(s2, "p1", { type: "nextPhase" })
    handleAction(s2, "p1", { type: "attack", instanceId: saso2.instanceId })
    assert(s2.players.p1.soulCore?.zone === "trash", "5b: ソウルコアがトラッシュに置かれる")
    assert(!s2.players.p1.field.spirits.some((sp) => sp.instanceId === kaku2.instanceId), "5b: 移し元の殻人スピリットは消滅する")
    assert(s2.players.p2.field.spirits.length === 0, "5b: 移し元が消滅しても相手スピリットを破壊する")
}

console.log("=== 6. F35 (BS33-056 サソリザン): 動かない場面（上限超過・非殻人・アルティメット） ===")
{
    // 6a: 移し元コスト5に対し相手がコスト6しかいない → 払えずソウルコアはそのまま
    const s1 = game("f35-over")
    const saso1 = putSpirit(s1, "p1", SASORIZAN, 1)
    const kaku1 = putSpirit(s1, "p1", KAKUJIN5, 1)
    moveSoulCore(s1.players.p1, { zone: "instance", instanceId: kaku1.instanceId })
    putSpirit(s1, "p2", COST6_SPIRIT, 1)
    handleAction(s1, "p1", { type: "nextPhase" })
    handleAction(s1, "p1", { type: "attack", instanceId: saso1.instanceId })
    assert(s1.players.p1.soulCore?.zone === "instance" && s1.players.p1.soulCore.instanceId === kaku1.instanceId, "6a: 上限超過しかいなければ払えずソウルコアはそのまま")
    assert(s1.players.p2.field.spirits.length === 1, "6a: コスト6の相手スピリットは破壊されない")

    // 6b: ソウルコアが殻人でない自分のスピリットにある → 払えない
    const s2 = game("f35-nonkaku")
    const saso2 = putSpirit(s2, "p1", SASORIZAN, 1)
    moveSoulCore(s2.players.p1, { zone: "instance", instanceId: saso2.instanceId }) // 異合（非殻人）
    putSpirit(s2, "p2", VANILLA, 1)
    handleAction(s2, "p1", { type: "nextPhase" })
    handleAction(s2, "p1", { type: "attack", instanceId: saso2.instanceId })
    assert(s2.players.p1.soulCore?.zone === "instance" && s2.players.p1.soulCore.instanceId === saso2.instanceId, "6b: 非殻人にソウルコアがあるときは払えない")
    assert(s2.players.p2.field.spirits.length === 1, "6b: 相手スピリットは破壊されない")

    // 6c: 相手にコスト5以下相当のアルティメットしかいない → 払えない
    const s3 = game("f35-ult")
    const saso3 = putSpirit(s3, "p1", SASORIZAN, 1)
    const kaku3 = putSpirit(s3, "p1", KAKUJIN5, 1)
    moveSoulCore(s3.players.p1, { zone: "instance", instanceId: kaku3.instanceId })
    putUltimate(s3, "p2", NON_JUTO_ULT, 1) // アルティメットのみ
    handleAction(s3, "p1", { type: "nextPhase" })
    handleAction(s3, "p1", { type: "attack", instanceId: saso3.instanceId })
    assert(s3.players.p1.soulCore?.zone === "instance" && s3.players.p1.soulCore.instanceId === kaku3.instanceId, "6c: 相手がアルティメットだけなら払えない")
    assert(s3.players.p2.field.ultimates.length === 1, "6c: 相手アルティメットは破壊されない")
}

console.log("すべてのチェックに合格しました 🎉（part1427）")
