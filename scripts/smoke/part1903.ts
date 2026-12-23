// smoke パート1903（BS41 u08：煌臨元カードを「足す」8枚と、その部品）
import {
    assert,
    createGame,
    createInstance,
    destroySpirit,
    getCard,
    handleAction,
    refreshLevelAsOverrides,
    resolveAction,
    runTurnStart,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import { attachBrave } from "../../server/src/logic/brave"
import { addFieldCardAsKourinOrigin } from "../../server/src/logic/keywords/kourinAdd"
import { KEYWORD_REGISTRY } from "../../shared/keywords"
import { activatableAbilities } from "../../shared/rules/activation"
import { validateBlock } from "../../server/src/logic/RuleValidator"

const C007 = "BS41-007" // 恐龍同盟 鉄面のダスプレトン（赤・コスト5・地竜）
const C023 = "BS41-023" // 魔界元帥ヴァルヴロッソ（紫・コスト8・呪鬼・煌臨）
const C026 = "BS41-026" // ヒナレンカク（緑・コスト3・爪鳥）
const C032 = "BS41-032" // オヤレンカク（緑・コスト6・爪鳥・煌臨）
const C053 = "BS41-053" // パイロットペンタン（黄・コスト4・歌鳥/漂精）
const C084 = "BS41-084" // ジュラシックスピア（赤・マジック・コスト4）
const CX04 = "BS41-X04" // 秩序軍司令官ノブレス・オブリージュ（白・コスト6・武装）
const CX06 = "BS41-X06" // 海賊龍皇ジークフリード・アビス（青・コスト9・古竜/異合・煌臨）

const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・地竜・BP1000）
const KOURIN_RED = "BS41-008" // 恐龍同盟 鎧角のドレッドロサウルス（赤・地竜・煌臨）
const KOURIN_PURPLE = "BS40-019" // 魔界騎士ジャズワース（紫・呪鬼・煌臨・煌臨時2ドロー）
const MAKAI_SPIRIT = "BS40-RV004" // 魔界七将デストロード（紫・スピリット・「魔界」含む）
const MAKAI_SPIRIT_2 = "BS01-X02" // 魔界七将デスペラード（紫・スピリット・「魔界」含む）
const AMPLE_WING = "BS41-059" // モビルペンタン アンプルウィング（黄/白・煌臨）
const NEXUS_RED = "BS01-098" // 燃えさかる戦場（赤・ネクサス）
const BRAVE_NORMAL = "BS10-062" // 砲凰竜フェニック・キャノン（赤・ブレイヴ・コスト5）
const BRAVE_IMAJIN = "BS35-067" // 武龍魔神（赤・異魔神ブレイヴ・コスト5）

console.log("=== 前提: カード・キーワードの機械確認 ===")
{
    assert(getCard(C007).name === "恐龍同盟 鉄面のダスプレトン" && getCard(C007).type === "spirit", "C007")
    assert(getCard(C023).name === "魔界元帥ヴァルヴロッソ" && getCard(C023).type === "spirit", "C023")
    assert(getCard(C026).name === "ヒナレンカク" && getCard(C026).type === "spirit", "C026")
    assert(getCard(C032).name === "オヤレンカク" && getCard(C032).type === "spirit", "C032")
    assert(getCard(C053).name === "パイロットペンタン" && getCard(C053).type === "spirit", "C053")
    assert(getCard(C084).name === "ジュラシックスピア" && getCard(C084).type === "magic", "C084")
    assert(getCard(CX04).name === "秩序軍司令官ノブレス・オブリージュ" && getCard(CX04).type === "spirit", "CX04")
    assert(getCard(CX06).name === "海賊龍皇ジークフリード・アビス" && getCard(CX06).type === "spirit", "CX06")
    assert(getCard(KOURIN_RED).name === "恐龍同盟 鎧角のドレッドロサウルス" && getCard(KOURIN_RED).family.includes("地竜"), "KOURIN_RED")
    assert(getCard(KOURIN_PURPLE).name === "魔界騎士ジャズワース", "KOURIN_PURPLE")
    assert(getCard(AMPLE_WING).name === "モビルペンタン アンプルウィング", "AMPLE_WING")
    assert(getCard(BRAVE_NORMAL).name === "砲凰竜フェニック・キャノン" && getCard(BRAVE_NORMAL).type === "brave", "BRAVE_NORMAL")
    assert(getCard(BRAVE_IMAJIN).name === "武龍魔神" && getCard(BRAVE_IMAJIN).braveSlots !== undefined, "BRAVE_IMAJIN")
    assert(KEYWORD_REGISTRY.daikoukai.label === "大煌海" && KEYWORD_REGISTRY.daikoukai.grant === "labelOnly", "キーワード【大煌海】")
}

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "red" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.players.p1.reserve = 12
    s.players.p2.reserve = 12
    s.players.p1.deck = Array.from({ length: 30 }, () => VANILLA)
    s.players.p2.deck = Array.from({ length: 30 }, () => VANILLA)
    return s
}

function putSpirit(s: GameState, pid: PlayerId, cardId: string, cores = 1): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function putNexus(s: GameState, pid: PlayerId, cardId: string, cores = 0): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.nexuses.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function acceptFirstOption(s: GameState, pid: PlayerId): void {
    const opt = s.pendingChoice?.options?.[0]
    assert(opt !== undefined, `選択肢がある (${s.pendingChoice?.kind} / ${s.pendingChoice?.prompt})`)
    assert(handleAction(s, pid, { type: "resolveChoice", option: opt! }) === null, `選択肢「${opt}」で進む`)
}

console.log("=== 1. BS41-007 召喚時：ネクサス破壊→《煌臨》スピリットの下に追加・ソウルコアもリザーブへ ===")
{
    const s = game("p1903-007-summon", false)
    const host = putSpirit(s, "p1", KOURIN_RED, 1)
    const nonKourin = putSpirit(s, "p1", VANILLA, 1)
    putNexus(s, "p2", NEXUS_RED, 1)
    s.players.p1.hand = [C007]
    s.players.p1.soulCore = { zone: "reserve" }
    const resBefore = s.players.p1.reserve

    handleAction(s, "p1", { type: "summon", handIndex: 0, cores: 2, placeSoulCoreFromReserve: true })
    assert(s.players.p2.field.nexuses.length === 0, "007-1: 相手ネクサスが破壊された")
    assert(!s.players.p1.field.spirits.some((sp) => sp.cardId === C007), "007-1: 自身は場から移動した")
    assert(host.kourinOrigins?.includes(C007) === true, "007-1: 《煌臨》持ちスピリットの下に追加された")
    assert(!nonKourin.kourinOrigins?.length, "007-1: 《煌臨》を持たないスピリットには追加されない")
    assert(s.players.p1.soulCore.zone === "reserve", `007-1: ソウルコアもリザーブへ戻る (got ${s.players.p1.soulCore.zone})`)
    assert(s.players.p1.reserve === resBefore - 3, `007-1: 乗っていたコアがリザーブへ戻る (${s.players.p1.reserve} === ${resBefore - 3})`)
}

console.log("=== 2. BS41-007 召喚時：破壊対象なし→追加されない／合体ブレイヴ破壊→追加される ===")
{
    const s = game("p1903-007-nodestroy", false)
    const host = putSpirit(s, "p1", KOURIN_RED, 1)
    s.players.p1.hand = [C007]
    handleAction(s, "p1", { type: "summon", handIndex: 0, cores: 1 })
    assert(s.players.p1.field.spirits.some((sp) => sp.cardId === C007), "007-1: 破壊できなかったので場に残る")
    assert(!host.kourinOrigins?.length, "007-1: 破壊できなかったので追加されない")

    const s2 = game("p1903-007-brave", false)
    const host2 = putSpirit(s2, "p1", KOURIN_RED, 1)
    const oppSp = putSpirit(s2, "p2", C007, 1)
    const oppBr = putSpirit(s2, "p2", BRAVE_NORMAL, 1)
    attachBrave(s2, "p2", oppSp, oppBr)
    s2.players.p1.hand = [C007]
    handleAction(s2, "p1", { type: "summon", handIndex: 0, cores: 1 })
    assert(s2.players.p2.field.combinedBraves.length === 0, "007-1: 相手の合体ブレイヴが破壊された")
    assert(host2.kourinOrigins?.includes(C007) === true, "007-1: 合体ブレイヴ破壊で自身を追加できた")
}

console.log("=== 3. 部品：合体ブレイヴ（残す／一緒に煌臨元）・異魔神2体合体・既存煌臨元・分身 ===")
{
    // 3a: 通常ブレイヴ合体中に煌臨元カードになる → 残さないを選ぶと一緒に追加される（Q6499）
    const s = game("p1903-brave-add", true)
    const host = putSpirit(s, "p1", KOURIN_RED, 1)
    host.kourinOrigins = [VANILLA]
    const sp = putSpirit(s, "p1", C007, 2)
    sp.kourinOrigins = [C026]
    const br = putSpirit(s, "p1", BRAVE_NORMAL, 1)
    attachBrave(s, "p1", sp, br)
    refreshLevelAsOverrides(s)

    addFieldCardAsKourinOrigin(s, "p1", sp, "spirit", host, "テスト")
    assert(s.pendingChoice?.braveKeep !== undefined && s.pendingChoice.skipLabel === "残さない（煌臨元カードにする）", "通常ブレイヴの残す/煌臨元カードにする選択が出る")
    assert(handleAction(s, "p1", { type: "resolveChoice" }) === null, "残さないで進む")
    assert(s.pendingChoice === null, "選択完了")
    assert(!s.players.p1.field.spirits.some((x) => x.cardId === BRAVE_NORMAL), "ブレイヴは場に残らない")
    assert(host.kourinOrigins?.join(",") === `${VANILLA},${C007},${C026},${BRAVE_NORMAL}`, `既存の煌臨元の下(末尾)に自身→自身の煌臨元→ブレイヴの順で積まれる (got ${host.kourinOrigins?.join(",")})`)

    // 3b: 「残す」を選ぶとスピリット状態のブレイヴとして場に残る
    const s2 = game("p1903-brave-keep", true)
    const host2 = putSpirit(s2, "p1", KOURIN_RED, 1)
    const sp2 = putSpirit(s2, "p1", C007, 2)
    const br2 = putSpirit(s2, "p1", BRAVE_NORMAL, 1)
    attachBrave(s2, "p1", sp2, br2)
    refreshLevelAsOverrides(s2)

    addFieldCardAsKourinOrigin(s2, "p1", sp2, "spirit", host2, "テスト")
    assert(s2.pendingChoice?.braveKeep !== undefined, "残す選択が出る")
    acceptFirstOption(s2, "p1")
    assert(s2.players.p1.field.spirits.some((x) => x.cardId === BRAVE_NORMAL), "ブレイヴがスピリット状態で場に残った")
    assert(host2.kourinOrigins?.join(",") === C007, "ホストの煌臨元は本体のみ")

    // 3c: 異魔神が2体と両合体している場合は選択に出ずもう一方と合体したまま残る（Q6631）
    const s3 = game("p1903-imajin-dual", true)
    const host3 = putSpirit(s3, "p1", KOURIN_RED, 1)
    const spA = putSpirit(s3, "p1", C007, 2)
    const spB = putSpirit(s3, "p1", CX04, 2)
    const imj = putSpirit(s3, "p1", BRAVE_IMAJIN, 1)
    attachBrave(s3, "p1", spA, imj, { slot: "left" })
    attachBrave(s3, "p1", spB, imj, { slot: "right" })
    refreshLevelAsOverrides(s3)

    addFieldCardAsKourinOrigin(s3, "p1", spA, "spirit", host3, "テスト")
    assert(s3.pendingChoice === null, "異魔神2体合体は選択が出ない（Q6631）")
    assert(spB.braveRefs?.some((r) => r.instanceId === imj.instanceId) === true, "異魔神はもう一方のスピリットと合体したまま残る")
    assert(host3.kourinOrigins?.join(",") === C007, "異魔神は煌臨元に入らない")

    // 3d: 分身スピリットは表向きのカードIDで煌臨元カードに追加される（Q7034）
    const s4 = game("p1903-bunshin", false)
    const host4 = putSpirit(s4, "p1", KOURIN_RED, 1)
    const bunshin = putSpirit(s4, "p1", VANILLA, 1)
    bunshin.bunshinOf = C026
    addFieldCardAsKourinOrigin(s4, "p1", bunshin, "spirit", host4, "テスト")
    assert(host4.kourinOrigins?.includes(C026) === true, "分身は表向きのカードIDで煌臨元に追加される（Q7034）")
}

console.log("=== 4. BS41-007 Lv2アタック時：BP以下破壊→自身を追加・バトルはアタッカー不在で続行（Q7094） ===")
{
    const s = game("p1903-007-attack", false)
    const host = putSpirit(s, "p1", KOURIN_RED, 1)
    const atk = putSpirit(s, "p1", C007, 2) // Lv2 BP6000
    putSpirit(s, "p2", VANILLA, 1) // BP1000 <= 6000

    handleAction(s, "p1", { type: "nextPhase" })
    handleAction(s, "p1", { type: "attack", instanceId: atk.instanceId })
    assert(s.players.p2.field.spirits.length === 0, "007-2: 相手スピリットが破壊された")
    assert(host.kourinOrigins?.includes(C007) === true, "007-2: 自身が《煌臨》スピリットの下に追加された")
    assert(s.battle !== null && s.battle.attackerInstanceId === "", "007-2: バトルはアタッカー不在で続行（Q7094）")
    assert(!host.isRested, "007-2: 追加先スピリットはアタックを引き継がない（回復のまま）")
}

console.log("=== 5. BS41-023 魔界元帥ヴァルヴロッソ：煌臨時トラッシュから魔界スピリット追加＆Lv2フラッシュ回復 ===")
{
    const s = game("p1903-023", true)
    const base = putSpirit(s, "p1", KOURIN_PURPLE, 3) // 紫・コスト6・呪鬼
    const otherJuki = putSpirit(s, "p1", KOURIN_PURPLE, 1)
    otherJuki.isRested = true
    s.players.p1.hand = [C023]
    s.players.p1.trashCards = [MAKAI_SPIRIT, MAKAI_SPIRIT_2, VANILLA, C084]
    s.players.p1.soulCore = { zone: "reserve" }

    handleAction(s, "p1", { type: "nextPhase" })
    handleAction(s, "p1", { type: "attack", instanceId: base.instanceId })
    handleAction(s, "p2", { type: "pass" })
    assert(handleAction(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: base.instanceId }) === null, "023-1: 煌臨成功")
    // 煌臨時（任意）を承諾
    assert(s.pendingChoice?.kind === "option", `023-2: 煌臨時の任意選択が出る (got ${s.pendingChoice?.kind})`)
    acceptFirstOption(s, "p1")
    // トラッシュから「魔界」スピリットを選ぶ（2枚だけ候補、VANILLA/C084は除外）
    assert(s.pendingChoice?.kind === "card" && s.pendingChoice.cardIndices?.length === 2, `023-2: 魔界スピリット2枚のみ候補 (got ${s.pendingChoice?.kind} / ${s.pendingChoice?.cardIndices?.length})`)
    assert(handleAction(s, "p1", { type: "resolveChoice", cardIndex: s.pendingChoice!.cardIndices![0]! }) === null, "023-2: 1枚目選択")
    // 2枚目も追加可能だが、任意（any）なのでスキップして1枚だけで完了
    assert(s.pendingChoice?.kind === "card" && s.pendingChoice.optional === true, "023-2: 2枚目はスキップ可")
    assert(handleAction(s, "p1", { type: "resolveChoice" }) === null, "023-2: スキップで完了")
    assert(s.pendingChoice === null, "023-2: 選択完了")

    const val = s.players.p1.field.spirits.find((sp) => sp.cardId === C023)!
    assert(val.kourinOrigins?.includes(MAKAI_SPIRIT) === true, "023-2: トラッシュから魔界スピリットを追加")
    assert(!val.kourinOrigins?.includes(MAKAI_SPIRIT_2), "023-2: スキップしたので2枚目は残る")
    assert(s.players.p1.trashCards.includes(MAKAI_SPIRIT_2) && !s.players.p1.trashCards.includes(MAKAI_SPIRIT), "023-2: トラッシュの枚数が整合")

    // Lv2フラッシュ：煌臨元1枚破棄→呪鬼1体回復（煌臨で相手へフラッシュ権が移るので p2 パス後）
    handleAction(s, "p2", { type: "pass" })
    const beforeOrigins = val.kourinOrigins!.length
    assert(handleAction(s, "p1", { type: "activateAbility", instanceId: val.instanceId, effectId: "BS41-023-e3" }) === null, "023-3: 起動成功")
    assert(s.pendingChoice?.kind === "option", `023-3: 破棄する煌臨元選択 (got ${s.pendingChoice?.kind})`)
    acceptFirstOption(s, "p1")
    if (s.pendingChoice?.kind === "target") {
        assert(handleAction(s, "p1", { type: "resolveChoice", instanceId: otherJuki.instanceId }) === null, "023-3: 回復対象選択")
    }
    assert(val.kourinOrigins!.length === beforeOrigins - 1, "023-3: 煌臨元1枚が破棄された")
    assert(!otherJuki.isRested, "023-3: 呪鬼スピリットが回復した")
}

console.log("=== 6. BS41-026 ヒナレンカク＆BS41-032 オヤレンカク ===")
{
    // 6a: 召喚時コアブースト + 相手の効果破壊でオヤレンカクの下へ追加（トラッシュに行かない）
    const s = game("p1903-026-destroy", false)
    const oya = putSpirit(s, "p1", C032, 1)
    s.players.p1.hand = [C026]
    const resBefore = s.players.p1.reserve
    handleAction(s, "p1", { type: "summon", handIndex: 0, cores: 1 })
    assert(s.players.p1.reserve === resBefore - 3 + 1, "026-1: 召喚時ボイドから1コア")

    const hina = s.players.p1.field.spirits.find((sp) => sp.cardId === C026)!
    const oppSrc = putSpirit(s, "p2", VANILLA, 1)
    resolveAction(s, "p2", oppSrc, { type: "destroy", count: 1, filter: { nameIs: "ヒナレンカク" } })
    assert(oya.kourinOrigins?.includes(C026) === true, "026-2: 相手破壊時にオヤレンカクの下へ追加された")
    assert(!s.players.p1.trashCards.includes(C026), "026-2: トラッシュへ行かない")
    assert(!s.players.p1.field.spirits.some((sp) => sp.instanceId === hina.instanceId), "026-2: 場から消えている")

    // 6b: 相手による消滅時（コア0）でもオヤレンカクの下へ追加される
    const s2 = game("p1903-026-vanish", false)
    const oya2 = putSpirit(s2, "p1", C032, 1)
    putSpirit(s2, "p1", C026, 1)
    const oppSrc2 = putSpirit(s2, "p2", VANILLA, 1)
    resolveAction(s2, "p2", oppSrc2, { type: "removeCores", from: ["spirit"], side: "opponent", to: "reserve", count: 1, filter: { nameIs: "ヒナレンカク" } })
    assert(oya2.kourinOrigins?.includes(C026) === true, "026-2: 相手消滅時にもオヤレンカクの下へ追加された")
    assert(!s2.players.p1.trashCards.includes(C026), "026-2: 消滅でもトラッシュへ行かない")

    // 6b2: BPバトル破壊時にもオヤレンカクの下へ追加される
    const s2b = game("p1903-026-battle", false)
    const oya2b = putSpirit(s2b, "p1", C032, 1)
    const hina2b = putSpirit(s2b, "p1", C026, 1) // BP2000
    const oppBig = putSpirit(s2b, "p2", CX04, 1) // BP6000
    handleAction(s2b, "p1", { type: "nextPhase" })
    handleAction(s2b, "p1", { type: "attack", instanceId: hina2b.instanceId })
    handleAction(s2b, "p2", { type: "pass" })
    handleAction(s2b, "p1", { type: "pass" })
    handleAction(s2b, "p2", { type: "block", instanceId: oppBig.instanceId })
    handleAction(s2b, "p2", { type: "pass" })
    handleAction(s2b, "p1", { type: "pass" })
    assert(oya2b.kourinOrigins?.includes(C026) === true, "026-2: BPバトル破壊時にもオヤレンカクの下へ追加された")
    assert(!s2b.players.p1.trashCards.includes(C026), "026-2: バトル破壊でもトラッシュへ行かない")

    // 6c: 合体中のヒナレンカクは追加されない／オヤレンカク不在時はプロンプトなしでトラッシュへ
    const s3 = game("p1903-026-combined", true)
    const oya3 = putSpirit(s3, "p1", C032, 1)
    const hina3 = putSpirit(s3, "p1", C026, 1)
    const br3 = putSpirit(s3, "p1", BRAVE_NORMAL, 1)
    attachBrave(s3, "p1", hina3, br3)
    const oppSrc3 = putSpirit(s3, "p2", VANILLA, 1)
    resolveAction(s3, "p2", oppSrc3, { type: "destroy", count: 1, filter: { nameIs: "ヒナレンカク" } })
    if (s3.pendingChoice?.braveKeep) acceptFirstOption(s3, "p1")
    assert(!oya3.kourinOrigins?.includes(C026), "026-2: 合体中は追加されない")
    assert(s3.players.p1.trashCards.includes(C026), "026-2: 合体中は通常どおりトラッシュへ")

    const s4 = game("p1903-026-no-oya", true)
    putSpirit(s4, "p1", C026, 1)
    const oppSrc4 = putSpirit(s4, "p2", VANILLA, 1)
    resolveAction(s4, "p2", oppSrc4, { type: "destroy", count: 1, filter: { nameIs: "ヒナレンカク" } })
    assert(s4.pendingChoice === null, "026-2: オヤレンカク不在ならプロンプトが出ない")
    assert(s4.players.p1.trashCards.includes(C026), "026-2: オヤレンカク不在なら通常どおりトラッシュへ")

    // 6d: BS41-032 オヤレンカク 煌臨時：場の合体していないヒナレンカクだけを好きなだけ追加（手札/トラッシュ・合体中は対象外＝Q6541）+ Lv2フラッシュ自身回復
    const s5 = game("p1903-032", true)
    const base5 = putSpirit(s5, "p1", C026, 3) // 爪鳥・コスト3（煌臨元になる）
    const hinaFree = putSpirit(s5, "p1", C026, 2)
    const hinaComb = putSpirit(s5, "p1", C026, 1)
    const br5 = putSpirit(s5, "p1", BRAVE_NORMAL, 1)
    attachBrave(s5, "p1", hinaComb, br5)
    s5.players.p1.hand = [C032, C026] // 手札のヒナレンカクは対象外
    s5.players.p1.trashCards = [C026] // トラッシュのヒナレンカクは対象外
    s5.players.p1.soulCore = { zone: "reserve" }

    handleAction(s5, "p1", { type: "nextPhase" })
    handleAction(s5, "p1", { type: "attack", instanceId: base5.instanceId })
    handleAction(s5, "p2", { type: "pass" })
    assert(handleAction(s5, "p1", { type: "kourin", handIndex: 0, targetInstanceId: base5.instanceId }) === null, "032-1: 煌臨成功")
    assert(s5.pendingChoice?.kind === "option", "032-2: 煌臨時の任意選択")
    acceptFirstOption(s5, "p1")
    // 場の非合体ヒナレンカクは hinaFree 1体のみ候補（hinaComb・手札・トラッシュは除外）
    assert(s5.pendingChoice?.kind === "target" && s5.pendingChoice.candidates.length === 1 && s5.pendingChoice.candidates[0] === hinaFree.instanceId, "032-2: 場の非合体ヒナレンカクのみ候補（Q6541）")
    assert(handleAction(s5, "p1", { type: "resolveChoice", instanceId: hinaFree.instanceId }) === null, "032-2: ヒナレンカク選択")
    assert(s5.pendingChoice === null, "032-2: 候補が尽きて完了")

    const oya5 = s5.players.p1.field.spirits.find((sp) => sp.cardId === C032)!
    assert(oya5.kourinOrigins?.length === 2, `032-2: 元の煌臨元＋ヒナレンカクで2枚 (got ${oya5.kourinOrigins?.length})`)
    assert(s5.players.p1.hand.includes(C026) && s5.players.p1.trashCards.includes(C026), "032-2: 手札・トラッシュのヒナレンカクは動いていない")
    assert(oya5.isRested, "032-3前提: 疲労中")

    // Lv2フラッシュ：煌臨元1枚破棄→自身回復（煌臨で相手へフラッシュ権が移るので p2 パス後）
    handleAction(s5, "p2", { type: "pass" })
    assert(handleAction(s5, "p1", { type: "activateAbility", instanceId: oya5.instanceId, effectId: "BS41-032-e3" }) === null, "032-3: 起動成功")
    if (s5.pendingChoice?.kind === "option") acceptFirstOption(s5, "p1")
    assert(!oya5.isRested, "032-3: 煌臨元1枚破棄で自身が回復した")
}

console.log("=== 7. BS41-053 パイロットペンタン：Lv2でモビルペンタン アンプルウィングに追加→ブロック不可／Lv1は不可なし ===")
{
    // 7a: Lv2 アタック時 → アンプルウィングに追加 → アタッカー不在＆ターン中ブロック不可
    const s = game("p1903-053-lv2", false)
    const pilot = putSpirit(s, "p1", C053, 3) // Lv2
    const mobile = putSpirit(s, "p1", AMPLE_WING, 1)
    const oppBlocker = putSpirit(s, "p2", VANILLA, 1)

    handleAction(s, "p1", { type: "nextPhase" })
    handleAction(s, "p1", { type: "attack", instanceId: pilot.instanceId })
    assert(mobile.kourinOrigins?.includes(C053) === true, "053-2a: モビルペンタン アンプルウィングの下に追加された")
    assert(s.battle !== null && s.battle.attackerInstanceId === "", "053-2a: アタッカー不在でバトル続行")
    // バトルを終わらせてモビルペンタンでアタック→ブロック不可を確認
    handleAction(s, "p2", { type: "pass" })
    handleAction(s, "p1", { type: "pass" })
    assert(s.battle === null, "053-2a: アタッカー不在のバトル終了")
    handleAction(s, "p1", { type: "attack", instanceId: mobile.instanceId })
    handleAction(s, "p2", { type: "pass" })
    handleAction(s, "p1", { type: "pass" })
    const blockErr = validateBlock(s, "p2", oppBlocker.instanceId)
    assert(blockErr !== null, "053-2a: Lv2効果でブロックされない")

    // 7b: Lv1 アタック時 → ブロック不可は付かない
    const s2 = game("p1903-053-lv1", false)
    const pilot1 = putSpirit(s2, "p1", C053, 1) // Lv1
    const mobile1 = putSpirit(s2, "p1", AMPLE_WING, 1)
    const oppBlocker1 = putSpirit(s2, "p2", VANILLA, 1)

    handleAction(s2, "p1", { type: "nextPhase" })
    handleAction(s2, "p1", { type: "attack", instanceId: pilot1.instanceId })
    assert(mobile1.kourinOrigins?.includes(C053) === true, "053-1a: Lv1でも追加自体はできる")
    handleAction(s2, "p2", { type: "pass" })
    handleAction(s2, "p1", { type: "pass" })
    handleAction(s2, "p1", { type: "attack", instanceId: mobile1.instanceId })
    handleAction(s2, "p2", { type: "pass" })
    handleAction(s2, "p1", { type: "pass" })
    const blockErr1 = validateBlock(s2, "p2", oppBlocker1.instanceId)
    assert(blockErr1 === null, `053-1a: Lv1なのでブロック可能 (got ${blockErr1})`)

    // 7c: Lv2 破壊時 → 追加＆ブロック不可
    const s3 = game("p1903-053-destroy", false)
    const pilot3 = putSpirit(s3, "p1", C053, 3) // Lv2
    const mobile3 = putSpirit(s3, "p1", AMPLE_WING, 1)
    const oppBlocker3 = putSpirit(s3, "p2", VANILLA, 1)
    destroySpirit(s3, "p1", pilot3.instanceId, "destroy", { sourcePid: "p2" })
    assert(mobile3.kourinOrigins?.includes(C053) === true, "053-2b: 破壊時にも追加される")
    assert(!s3.players.p1.trashCards.includes(C053), "053-2b: トラッシュに行かない")
    handleAction(s3, "p1", { type: "nextPhase" })
    handleAction(s3, "p1", { type: "attack", instanceId: mobile3.instanceId })
    handleAction(s3, "p2", { type: "pass" })
    handleAction(s3, "p1", { type: "pass" })
    assert(validateBlock(s3, "p2", oppBlocker3.instanceId) !== null, "053-2b: 破壊時追加でもブロック不可が付く")

    // 7d: Lv1 破壊時 → 追加されるが、ブロック不可は付かない
    const s4 = game("p1903-053-destroy-lv1", false)
    const pilot4 = putSpirit(s4, "p1", C053, 1) // Lv1
    const mobile4 = putSpirit(s4, "p1", AMPLE_WING, 1)
    const oppBlocker4 = putSpirit(s4, "p2", VANILLA, 1)
    destroySpirit(s4, "p1", pilot4.instanceId, "destroy", { sourcePid: "p2" })
    assert(mobile4.kourinOrigins?.includes(C053) === true, "053-1b: Lv1でも破壊時に追加される")
    handleAction(s4, "p1", { type: "nextPhase" })
    handleAction(s4, "p1", { type: "attack", instanceId: mobile4.instanceId })
    handleAction(s4, "p2", { type: "pass" })
    handleAction(s4, "p1", { type: "pass" })
    assert(validateBlock(s4, "p2", oppBlocker4.instanceId) === null, "053-1b: Lv1なのでブロックできる")
}

console.log("=== 8. BS41-084 ジュラシックスピア：シンボル2以上破壊(破壊時無効)→手札の地竜2枚まで追加／空振りでも追加／トラッシュ耐性 ===")
{
    // 8a: シンボル2つ以上の相手（破壊時効果あり＝C026にシンボル追加）を破壊→破壊時無効＋手札の地竜2枚まで追加
    const s = game("p1903-084", true)
    const myHost = putSpirit(s, "p1", KOURIN_RED, 1) // 《煌臨》＆地竜
    const atk = putSpirit(s, "p1", VANILLA, 1)
    const oppOya = putSpirit(s, "p2", C032, 1)
    const oppHina = putSpirit(s, "p2", C026, 1) // 相手破壊時効果持ち
    s.timedEffects.push({
        ownerPid: "p2",
        target: { kind: "instance", instanceId: oppHina.instanceId },
        until: "turn",
        content: [{ type: "symbolAdd", color: "green", count: 1 }],
    })
    refreshLevelAsOverrides(s)
    s.players.p1.hand = [C084, C007, VANILLA, C026] // 地竜2枚(C007, VANILLA) + 非地竜(C026)

    handleAction(s, "p1", { type: "nextPhase" })
    handleAction(s, "p1", { type: "attack", instanceId: atk.instanceId })
    handleAction(s, "p2", { type: "pass" })
    assert(handleAction(s, "p1", { type: "castMagic", handIndex: 0, timing: "flash" }) === null, "084-2: マジック使用")
    // 破壊対象は oppHina のみ→自動選択で破壊、破壊時効果は抑止されるので oppOya の下に入らずトラッシュへ
    assert(s.players.p2.trashCards.includes(C026) && !oppOya.kourinOrigins?.length, "084-2: 破壊したスピリットの効果は発揮されない")
    // 続いて手札の地竜追加（任意）
    assert(s.pendingChoice?.kind === "card" && s.pendingChoice.cardIndices?.length === 2, `084-2: 手札の地竜2枚のみ候補 (got ${s.pendingChoice?.kind}/${s.pendingChoice?.cardIndices?.length})`)
    assert(handleAction(s, "p1", { type: "resolveChoice", cardIndex: s.pendingChoice!.cardIndices![0]! }) === null, "084-2: 1枚目追加")
    assert(s.pendingChoice?.kind === "card" && s.pendingChoice.cardIndices?.length === 1, "084-2: 2枚目の地竜候補")
    assert(handleAction(s, "p1", { type: "resolveChoice", cardIndex: s.pendingChoice!.cardIndices![0]! }) === null, "084-2: 2枚目追加")
    assert(s.pendingChoice === null, "084-2: 追加完了")
    assert(myHost.kourinOrigins?.includes(C007) === true && myHost.kourinOrigins?.includes(VANILLA) === true, "084-2: 手札の地竜2枚が煌臨元に追加された")
    assert(s.players.p1.hand.includes(C026), "084-2: 非地竜は手札に残る")

    // 8b: 破壊対象がいなくても手札の地竜を追加できる
    const s2 = game("p1903-084-miss", false)
    const myHost2 = putSpirit(s2, "p1", KOURIN_RED, 1)
    const atk2 = putSpirit(s2, "p1", VANILLA, 1)
    s2.players.p1.hand = [C084, C007]
    handleAction(s2, "p1", { type: "nextPhase" })
    handleAction(s2, "p1", { type: "attack", instanceId: atk2.instanceId })
    handleAction(s2, "p2", { type: "pass" })
    handleAction(s2, "p1", { type: "castMagic", handIndex: 0, timing: "flash" })
    assert(myHost2.kourinOrigins?.includes(C007) === true, "084-2: 破壊空振りでも手札の地竜を追加できる")

    // 8c: トラッシュ耐性（trashImmunity）でトラッシュからの回収効果を受けない
    const s3 = game("p1903-084-immune", false)
    s3.players.p1.trashCards = [C084]
    resolveAction(s3, "p1", null, {
        type: "moveCards",
        from: "trash",
        dest: "hand",
        count: 1,
        pick: { cardType: "magic" },
    })
    assert(s3.players.p1.trashCards.includes(C084) && !s3.players.p1.hand.includes(C084), "084-1: トラッシュ耐性で回収されない")
}

console.log("=== 9. BS41-X04 ノブレス・オブリージュ：召喚時バウンス・Lv2フラッシュ(回復→煌臨時)・離脱時召喚 ===")
{
    // 9a: 召喚時：煌臨中ではない相手スピリットすべてを手札に戻す
    const s = game("p1903-x04-summon", false)
    const oppPlain = putSpirit(s, "p2", VANILLA, 1)
    const oppKourin = putSpirit(s, "p2", KOURIN_RED, 1)
    oppKourin.kourinOrigins = [VANILLA]
    s.players.p1.hand = [CX04]
    handleAction(s, "p1", { type: "summon", handIndex: 0, cores: 1 })
    assert(!s.players.p2.field.spirits.some((sp) => sp.instanceId === oppPlain.instanceId), "X04-2: 非煌臨スピリットは手札へ")
    assert(s.players.p2.hand.includes(VANILLA), "X04-2: 相手の手札に戻った")
    assert(s.players.p2.field.spirits.some((sp) => sp.instanceId === oppKourin.instanceId), "X04-2: 煌臨中スピリットは場に残る")

    // 9b: Lv2フラッシュ：他に《煌臨》スピリットがいないときは起動不可
    const s2 = game("p1903-x04-nohost", false)
    const x04Solo = putSpirit(s2, "p1", CX04, 3) // Lv2
    handleAction(s2, "p1", { type: "nextPhase" })
    handleAction(s2, "p1", { type: "attack", instanceId: x04Solo.instanceId })
    handleAction(s2, "p2", { type: "pass" })
    const acts = activatableAbilities(s2, "p1", x04Solo)
    assert(!acts.some((a) => a.effectId === "BS41-X04-e3"), "X04-3: 他に《煌臨》スピリットがいなければ起動不可")

    // 9c: Lv2フラッシュ：疲労した《煌臨》スピリット（BS40-019：煌臨時2ドロー）の下へ追加 → 回復してから煌臨時発揮（Q6633）
    const s3 = game("p1903-x04-flash", false)
    const x04 = putSpirit(s3, "p1", CX04, 3) // Lv2
    const targetKourin = putSpirit(s3, "p1", KOURIN_PURPLE, 1) // 煌臨時2ドロー
    targetKourin.isRested = true
    const handBefore = s3.players.p1.hand.length
    handleAction(s3, "p1", { type: "nextPhase" })
    handleAction(s3, "p1", { type: "attack", instanceId: x04.instanceId })
    handleAction(s3, "p2", { type: "pass" })
    assert(handleAction(s3, "p1", { type: "activateAbility", instanceId: x04.instanceId, effectId: "BS41-X04-e3" }) === null, "X04-3: 起動成功")
    assert(targetKourin.kourinOrigins?.includes(CX04) === true, "X04-3: 煌臨元に追加された")
    assert(!targetKourin.isRested, "X04-3: 追加先スピリットが回復した")
    assert(s3.players.p1.hand.length === handBefore + 2, `X04-3: 追加先の煌臨時(2ドロー)が発揮した (${s3.players.p1.hand.length} === ${handBefore + 2})`)

    // 9d: 煌臨元効果：相手の効果でフィールドを離れるときにノーコスト召喚できる
    const s4 = game("p1903-x04-origin-leave", false)
    const host4 = putSpirit(s4, "p1", KOURIN_RED, 1)
    host4.kourinOrigins = [CX04]
    const oppSrcX04 = putSpirit(s4, "p2", VANILLA, 1)
    resolveAction(s4, "p2", oppSrcX04, { type: "destroy", count: 1 })
    assert(s4.players.p1.field.spirits.some((sp) => sp.cardId === CX04), "X04-1: 相手の効果で離れたとき煌臨元からノーコスト召喚された")
}

console.log("=== 10. BS41-X06 海賊龍皇ジークフリード・アビス：【大煌海】割り振り追加＆破壊／【煌臨中】ブロックされず青シンボル追加 ===")
{
    // 10a: 【大煌海】インタラクティブ割り振り：ネクサス2つを別の《煌臨》スピリット2体に1つずつ追加→相手スピリット2体破壊
    const s = game("p1903-x06-daikoukai", true)
    const base = putSpirit(s, "p1", CX04, 3) // コスト6（BS41-X06の煌臨対象）
    const otherKourin = putSpirit(s, "p1", KOURIN_RED, 1)
    const nx1 = putNexus(s, "p1", NEXUS_RED, 2)
    const nx2 = putNexus(s, "p1", NEXUS_RED, 1)
    const opp1 = putSpirit(s, "p2", VANILLA, 1)
    const opp2 = putSpirit(s, "p2", VANILLA, 1)
    s.players.p1.hand = [CX06]
    s.players.p1.soulCore = { zone: "reserve" }
    const resBefore = s.players.p1.reserve

    handleAction(s, "p1", { type: "nextPhase" })
    handleAction(s, "p1", { type: "attack", instanceId: base.instanceId })
    handleAction(s, "p2", { type: "pass" })
    assert(handleAction(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: base.instanceId }) === null, "X06-1: 煌臨成功")
    const abyss = s.players.p1.field.spirits.find((sp) => sp.cardId === CX06)!

    // 【大煌海】任意承諾
    assert(s.pendingChoice?.kind === "option", "X06-2: 【大煌海】任意選択")
    acceptFirstOption(s, "p1")
    // ネクサス1つ目を選ぶ → 追加先を選ぶ（abyss）
    assert(s.pendingChoice?.kind === "target" && s.pendingChoice.candidates.length === 2, "X06-2: ネクサス2つが候補")
    assert(handleAction(s, "p1", { type: "resolveChoice", instanceId: nx1.instanceId }) === null, "X06-2: ネクサス1選択")
    assert(s.pendingChoice?.kind === "target" && s.pendingChoice.candidates.length === 2, "X06-2: 追加先《煌臨》スピリット2体が候補")
    assert(handleAction(s, "p1", { type: "resolveChoice", instanceId: abyss.instanceId }) === null, "X06-2: abyssへ追加")
    // ネクサス2つ目を選ぶ → 追加先を選ぶ（otherKourin）
    assert(s.pendingChoice?.kind === "target" && s.pendingChoice.candidates.length === 1, "X06-2: 残りネクサス1つ")
    assert(handleAction(s, "p1", { type: "resolveChoice", instanceId: nx2.instanceId }) === null, "X06-2: ネクサス2選択")
    assert(s.pendingChoice?.kind === "target" && s.pendingChoice.candidates.length === 2, "X06-2: 2つ目の追加先選択")
    assert(handleAction(s, "p1", { type: "resolveChoice", instanceId: otherKourin.instanceId }) === null, "X06-2: otherKourinへ追加")
    // 相手スピリット2体破壊の対象選択
    if (s.pendingChoice?.kind === "target") handleAction(s, "p1", { type: "resolveChoice", instanceId: opp1.instanceId })
    if (s.pendingChoice?.kind === "target") handleAction(s, "p1", { type: "resolveChoice", instanceId: opp2.instanceId })
    assert(s.pendingChoice === null, "X06-2: 選択完了")

    assert(s.players.p1.field.nexuses.length === 0, "X06-2: ネクサス2つが移動した")
    assert(abyss.kourinOrigins?.includes(NEXUS_RED) === true && otherKourin.kourinOrigins?.includes(NEXUS_RED) === true, "X06-2: 2体の《煌臨》スピリットへ割り振り追加された")
    assert(s.players.p1.reserve === resBefore - 1 + 3, `X06-2: ソウルコア1支払い＋ネクサスのコア3がリザーブへ (${s.players.p1.reserve} === ${resBefore + 2})`)
    assert(s.players.p2.field.spirits.length === 0, "X06-2: 追加したネクサス2つにつき相手スピリット2体破壊")

    // 10b: そのままブロックされずに解決 → 煌臨元2枚（CX04＋NEXUS_RED）ぶん青シンボル+2 → 元1+2=3点ダメージ
    // （煌臨で相手へフラッシュ権が移っているので p2→p1 の順でパスし、ブロック宣言で p2 パス）
    const lifeBefore = s.players.p2.life
    handleAction(s, "p2", { type: "pass" })
    handleAction(s, "p1", { type: "pass" })
    assert(handleAction(s, "p2", { type: "takeLife" }) === null, "X06-3: ブロックせずライフで受ける")
    assert(s.players.p2.life === lifeBefore - 3, `X06-3: 元青1＋煌臨元2枚ぶん追加でライフ-3 (${lifeBefore} -> ${s.players.p2.life})`)

    // 10c: ネクサス0個のときは相手スピリットを破壊しない
    const s2 = game("p1903-x06-nonexus", false)
    const base2 = putSpirit(s2, "p1", CX04, 3)
    putSpirit(s2, "p2", VANILLA, 1)
    s2.players.p1.hand = [CX06]
    s2.players.p1.soulCore = { zone: "reserve" }
    handleAction(s2, "p1", { type: "nextPhase" })
    handleAction(s2, "p1", { type: "attack", instanceId: base2.instanceId })
    handleAction(s2, "p2", { type: "pass" })
    handleAction(s2, "p1", { type: "kourin", handIndex: 0, targetInstanceId: base2.instanceId })
    assert(s2.players.p2.field.spirits.length === 1, "X06-2: ネクサス0個なら相手スピリットを破壊しない")
}

console.log("ALL PASSED (part1903)")
