// smoke パート1970（BSC31 u05：017・033・043・044・045・CP02。F31-3・6・7・8＋CP02は既存部品）
import {
    assert,
    createGame,
    createInstance,
    destroySpirit,
    effectiveCost,
    fireSummonTrigger,
    getCard,
    handleAction,
    refreshLevelAsOverrides,
    resolveAction,
    runTurnStart,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"

const C017 = "BSC31-017" // ［学園制服］アメディス・ソーニャック（黄・コスト3・アブソリューツ）
const C018 = "BSC31-018" // ［水晶の歌姫］アメディス・ソーニャック（黄・コスト7）
const C033 = "BSC31-033" // ［学園の四魔女］イルマ・イマージュ（黄・コスト6・トワイライトゴシック）
const C043 = "BSC31-043" // ［学園制服］フォーミュリア・エグゼシータ（黄・コスト4・ダブルビビッド・制服）
const C044 = "BSC31-044" // ［学園制服］ゲイル・フェニーク（黄・コスト4・ダブルビビッド・制服）
const X04 = "BSC31-X04" // ［サマードライブ］フォーミュリア・エグゼシータ（黄・制服なし）
const X05 = "BSC31-X05" // ［サマードライブ］ゲイル・フェニーク（黄・制服なし）
const CP02 = "BSC31-CP02" // 仮面女子Rockな萌姫モア（黄・スピリット・コスト5）
const SONG_MAGIC = "BSC31-056" // 私のグリモワール（黄・マジック・【タイプ：歌】・コスト3）
const NON_SONG_YELLOW = "BS01-142" // 黄・マジック（【歌】なし）
const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(C017).name === "［学園制服］アメディス・ソーニャック" && getCard(C017).cost === 3, "C017は［学園制服］アメディス・ソーニャック")
    assert(getCard(C018).name === "［水晶の歌姫］アメディス・ソーニャック", "C018は［水晶の歌姫］アメディス・ソーニャック")
    assert(getCard(C033).name === "［学園の四魔女］イルマ・イマージュ" && getCard(C033).cost === 6, "C033は［学園の四魔女］イルマ・イマージュ")
    assert(getCard(C043).name === "［学園制服］フォーミュリア・エグゼシータ" && (getCard(C043).team ?? []).includes("ダブルビビッド"), "C043はダブルビビッド")
    assert(getCard(C044).name === "［学園制服］ゲイル・フェニーク" && (getCard(C044).team ?? []).includes("ダブルビビッド"), "C044はダブルビビッド")
    assert(getCard(X04).name.includes("フォーミュリア・エグゼシータ") && !getCard(X04).family.includes("制服"), "X04は制服なしのフォーミュリア・エグゼシータ")
    assert(getCard(X05).name.includes("ゲイル・フェニーク") && !getCard(X05).family.includes("制服"), "X05は制服なしのゲイル・フェニーク")
    assert(getCard(CP02).name === "仮面女子Rockな萌姫モア" && getCard(CP02).type === "spirit" && getCard(CP02).cost === 5, "CP02は仮面女子Rockな萌姫モア")
    assert(getCard(SONG_MAGIC).type === "magic" && (getCard(SONG_MAGIC).typeTags ?? []).includes("歌"), "SONG_MAGICは歌マジック")
    assert(getCard(NON_SONG_YELLOW).type === "magic" && !(getCard(NON_SONG_YELLOW).typeTags ?? []).includes("歌"), "NON_SONG_YELLOWは歌でないマジック")
    assert(getCard(VANILLA).name === "ロクケラトプス" && getCard(VANILLA).cost === 1, "VANILLAはコスト1のバニラ")
}

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "yellow", p2: "red" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.players.p1.reserve = 10
    s.players.p2.reserve = 10
    s.players.p1.deck = Array.from({ length: 40 }, () => VANILLA)
    s.players.p2.deck = Array.from({ length: 40 }, () => VANILLA)
    return s
}

function put(s: GameState, pid: PlayerId, cardId: string, cores = 1): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

console.log("=== 1. CP02-1: 召喚時（ライフ3以下でライフ+1・相手コア2個リザーブ／4以上は不発） ===")
{
    const s = game("cp02-e1-ok")
    s.players.p1.life = 3
    const moa = put(s, "p1", CP02, 1)
    const opp = put(s, "p2", VANILLA, 3)
    const oppResBefore = s.players.p2.reserve
    fireSummonTrigger(s, "p1", moa)
    assert(s.players.p1.life === 4, `ライフ3→4（実際: ${s.players.p1.life}）`)
    assert(opp.cores === 1, `相手スピリットのコア3→1（実際: ${opp.cores}）`)
    assert(s.players.p2.reserve === oppResBefore + 2, "相手リザーブ+2")

    const s2 = game("cp02-e1-ng")
    s2.players.p1.life = 4
    const moa2 = put(s2, "p1", CP02, 1)
    const opp2 = put(s2, "p2", VANILLA, 3)
    fireSummonTrigger(s2, "p1", moa2)
    assert(s2.players.p1.life === 4 && opp2.cores === 3, "ライフ4以上では不発")
}

console.log("=== 2. CP02-2: 相手による破壊時（トラッシュのコア1個をリザーブへ→同じ状態で残る。既存 pay+placeCores+remainOnFieldSelf） ===")
{
    // 2a. 疲労状態で相手効果破壊→トラッシュのコア1個をリザーブへ移し、疲労状態のまま残る
    const s = game("cp02-e2-keep-rested")
    const moa = put(s, "p1", CP02, 2) // Lv2
    moa.isRested = true
    s.players.p1.trashCores = 2
    const resBefore = s.players.p1.reserve
    destroySpirit(s, "p1", moa.instanceId, "destroy", { sourcePid: "p2", sourceType: "spirit" })
    assert(s.players.p1.field.spirits.some((x) => x.instanceId === moa.instanceId), "破壊されずフィールドに残る")
    assert(moa.isRested === true, "同じ状態（疲労状態）のまま残る")
    assert(s.players.p1.trashCores === 1 && s.players.p1.reserve === resBefore + 1, "トラッシュのコア1個がリザーブへ移動")

    // 2b. トラッシュにコアが無ければ残れない
    const s2 = game("cp02-e2-no-trash")
    const moa2 = put(s2, "p1", CP02, 2)
    s2.players.p1.trashCores = 0
    s2.players.p1.soulCore = { zone: "reserve" }
    destroySpirit(s2, "p1", moa2.instanceId, "destroy", { sourcePid: "p2", sourceType: "spirit" })
    assert(!s2.players.p1.field.spirits.some((x) => x.instanceId === moa2.instanceId), "トラッシュにコアが無ければ残れない")

    // 2c. 自分の効果の破壊では残れない
    const s3 = game("cp02-e2-own-destroy")
    const moa3 = put(s3, "p1", CP02, 2)
    s3.players.p1.trashCores = 2
    destroySpirit(s3, "p1", moa3.instanceId, "destroy", { sourcePid: "p1", sourceType: "spirit" })
    assert(!s3.players.p1.field.spirits.some((x) => x.instanceId === moa3.instanceId), "自分の効果の破壊では残れない")

    // 2d. Lv1 では残れない
    const s4 = game("cp02-e2-lv1")
    const moa4 = put(s4, "p1", CP02, 1)
    s4.players.p1.trashCores = 2
    destroySpirit(s4, "p1", moa4.instanceId, "destroy", { sourcePid: "p2", sourceType: "spirit" })
    assert(!s4.players.p1.field.spirits.some((x) => x.instanceId === moa4.instanceId), "Lv1 では残れない")

    // 2e. 対話あり：断ると破壊される
    const s5 = game("cp02-e2-decline", true)
    const moa5 = put(s5, "p1", CP02, 2)
    s5.players.p1.trashCores = 2
    s5.players.p1.soulCore = { zone: "reserve" }
    destroySpirit(s5, "p1", moa5.instanceId, "destroy", { sourcePid: "p2", sourceType: "spirit" })
    assert(s5.pendingChoice !== undefined, "対話ありで確認が出る")
    const noOpt = (s5.pendingChoice?.options ?? [])[1]
    handleAction(s5, "p1", { type: "resolveChoice", ...(noOpt !== undefined ? { option: noOpt } : {}) })
    assert(!s5.players.p1.field.spirits.some((x) => x.instanceId === moa5.instanceId), "断れば破壊される")
    assert(s5.players.p1.trashCores === 2, "断ればトラッシュのコアは動かない")

    // 2f. 対話あり：トラッシュに通常コアと[ソウルコア]の両方があるとき、ソウルコアを含める選択をして再開し残る
    const s6 = game("cp02-e2-soul-choice", true)
    const moa6 = put(s6, "p1", CP02, 2)
    s6.players.p1.trashCores = 2
    s6.players.p1.soulCore = { zone: "trash" }
    const res6Before = s6.players.p1.reserve
    destroySpirit(s6, "p1", moa6.instanceId, "destroy", { sourcePid: "p2", sourceType: "spirit" })
    assert(s6.pendingChoice !== undefined, "まず発動確認が出る")
    const yesOpt = (s6.pendingChoice?.options ?? [])[0]!
    handleAction(s6, "p1", { type: "resolveChoice", option: yesOpt })
    assert(s6.pendingChoice?.kind === "option" && (s6.pendingChoice.options ?? []).some((o) => o.includes("[ソウルコア]を含める")), `ソウルコア選択が出る（実際: ${s6.pendingChoice?.kind} / ${s6.pendingChoice?.prompt}）`)
    const soulOpt = (s6.pendingChoice?.options ?? []).find((o) => o.includes("[ソウルコア]を含める"))!
    handleAction(s6, "p1", { type: "resolveChoice", option: soulOpt })
    assert(!s6.pendingChoice, "選択後に再開して完了する")
    assert(s6.players.p1.field.spirits.some((x) => x.instanceId === moa6.instanceId), "ソウルコアを動かしてフィールドに残る")
    assert((s6.players.p1.soulCore?.zone as string | undefined) === "reserve", `ソウルコアがリザーブへ移った（実際: ${s6.players.p1.soulCore?.zone}）`)
    assert(s6.players.p1.trashCores === 1 && s6.players.p1.reserve === res6Before + 1, "トラッシュ1減・リザーブ1増")

    // 2g. トラッシュにソウルコア1個だけでも払えて残る
    const s7 = game("cp02-e2-soul-only")
    const moa7 = put(s7, "p1", CP02, 2)
    s7.players.p1.trashCores = 1
    s7.players.p1.soulCore = { zone: "trash" }
    destroySpirit(s7, "p1", moa7.instanceId, "destroy", { sourcePid: "p2", sourceType: "spirit" })
    assert(s7.players.p1.field.spirits.some((x) => x.instanceId === moa7.instanceId), "ソウルコア1個だけでも残る")
    assert((s7.players.p1.soulCore?.zone as string | undefined) === "reserve", "ソウルコアがリザーブへ移る")
}

console.log("=== 3. BSC31-017: F31-3（trashReturnOnNameSummoned.team + paidCostOnly）＆017-2 ===")
{
    // 3a. ダブルビビッドの有償召喚でトラッシュの017が2枚とも手札に戻る
    const s = game("c017-e1-paid")
    s.players.p1.trashCards.push(C017, C017)
    s.players.p1.hand = [C043]
    handleAction(s, "p1", { type: "summon", handIndex: 0 })
    assert(s.players.p1.hand.filter((id) => id === C017).length === 2, `有償召喚で2枚戻る（実際: ${s.players.p1.hand.filter((id) => id === C017).length}）`)
    assert(!s.players.p1.trashCards.includes(C017), "トラッシュから017が無くなる")

    // 3b. ダブルビビッドの無償召喚では戻らない
    const s2 = game("c017-e1-free")
    s2.players.p1.trashCards.push(C017)
    s2.players.p1.hand = [C043]
    resolveAction(s2, "p1", null, { type: "moveCards", from: "hand", count: 1, dest: "summon", pay: "free", pick: { cardType: "spirit", team: "ダブルビビッド" } })
    assert(s2.players.p1.trashCards.includes(C017) && !s2.players.p1.hand.includes(C017), "無償召喚では戻らない")

    // 3c. チーム外の有償召喚では戻らない
    const s3 = game("c017-e1-other-team")
    s3.players.p1.trashCards.push(C017)
    s3.players.p1.hand = [VANILLA]
    handleAction(s3, "p1", { type: "summon", handIndex: 0 })
    assert(s3.players.p1.trashCards.includes(C017), "チーム外の有償召喚では戻らない")

    // 3d. 相手のダブルビビッド有償召喚では戻らない
    const s4 = game("c017-e1-opp")
    s4.turnPlayer = "p2"
    s4.players.p1.trashCards.push(C017)
    s4.players.p2.hand = [C043]
    handleAction(s4, "p2", { type: "summon", handIndex: 0 })
    assert(s4.players.p1.trashCards.includes(C017), "相手の召喚では戻らない")

    // 3e. 017-2: Lv2アタック時、自身をデッキの下に戻してトラッシュの「アメディス・ソーニャック」を無償召喚（Q12183）
    const s5 = game("c017-e2-ok")
    const ame = put(s5, "p1", C017, 2) // Lv2
    s5.players.p1.trashCards.push(C018)
    handleAction(s5, "p1", { type: "nextPhase" })
    handleAction(s5, "p1", { type: "attack", instanceId: ame.instanceId })
    assert(!s5.players.p1.field.spirits.some((x) => x.instanceId === ame.instanceId), "017自身はデッキの下へ戻る")
    assert(s5.players.p1.deck[s5.players.p1.deck.length - 1] === C017, "デッキの一番下に017がある")
    const summonedC018 = s5.players.p1.field.spirits.find((x) => x.cardId === C018)
    assert(summonedC018 !== undefined, "トラッシュのC018が無償召喚される")
    assert(s5.battle !== null && s5.battle.attackerInstanceId !== summonedC018?.instanceId, "アタックしているスピリットがいない状態でバトル（フラッシュ）が続き、召喚したC018はアタック中にならない（Q12183）")

    // 3f. 017-2: Lv1では発揮しない
    const s6 = game("c017-e2-lv1")
    const ame6 = put(s6, "p1", C017, 1) // Lv1
    s6.players.p1.trashCards.push(C018)
    handleAction(s6, "p1", { type: "nextPhase" })
    handleAction(s6, "p1", { type: "attack", instanceId: ame6.instanceId })
    assert(s6.players.p1.field.spirits.some((x) => x.instanceId === ame6.instanceId) && s6.players.p1.trashCards.includes(C018), "Lv1では発揮しない")
}

console.log("=== 4. BSC31-033: F31-6（magicFreeGrant.typeTag）＆033-2（Lv3耐性） ===")
{
    // 4a. お互いのアタックステップに歌マジックだけ無償、歌でない黄マジック・メインステップは有償
    const s = game("c033-e1")
    put(s, "p1", C033, 1) // Lv1
    assert(effectiveCost(s, "p1", getCard(SONG_MAGIC), false, [], false, true) > 0, "メインステップでは歌マジックも有償")
    s.phase = "attack"
    assert(effectiveCost(s, "p1", getCard(SONG_MAGIC), false, [], false, true) === 0, "自分のアタックステップでは歌マジックが無償")
    assert(effectiveCost(s, "p1", getCard(NON_SONG_YELLOW), false, [], false, true) > 0, "歌でない黄マジックは有償のまま")
    s.turnPlayer = "p2"
    assert(effectiveCost(s, "p1", getCard(SONG_MAGIC), false, [], false, true) === 0, "相手のアタックステップでも歌マジックが無償")
    assert(effectiveCost(s, "p1", getCard(SONG_MAGIC), false, [], true, false) > 0, "手元（tegamoto）の歌マジックは無償にならない")

    // 4b. 033-2: Lv3・フィールドに歌マジックがある間、トワイライトゴシックが相手スピリットの効果を受けない
    const s2 = game("c033-e2-immune")
    const irma = put(s2, "p1", C033, 3) // Lv3
    s2.players.p1.field.magics.push(createInstance(SONG_MAGIC, s2.turn, 0))
    const oppSp = put(s2, "p2", VANILLA, 1)
    resolveAction(s2, "p2", oppSp, { type: "destroy", count: 1, filter: { maxBp: 10000 } })
    assert(s2.players.p1.field.spirits.some((x) => x.instanceId === irma.instanceId), "Lv3＋歌マジックありで相手スピリットの効果を受けない")

    // 4c. 歌マジックが無い・Lv2では耐性が働かず破壊される
    const s3 = game("c033-e2-no-song")
    const irma3 = put(s3, "p1", C033, 3)
    const oppSp3 = put(s3, "p2", VANILLA, 1)
    resolveAction(s3, "p2", oppSp3, { type: "destroy", count: 1, filter: { maxBp: 10000 } })
    assert(!s3.players.p1.field.spirits.some((x) => x.instanceId === irma3.instanceId), "歌マジックが無ければ破壊される")

    const s4 = game("c033-e2-lv2")
    const irma4 = put(s4, "p1", C033, 2) // Lv2
    s4.players.p1.field.magics.push(createInstance(SONG_MAGIC, s4.turn, 0))
    const oppSp4 = put(s4, "p2", VANILLA, 1)
    resolveAction(s4, "p2", oppSp4, { type: "destroy", count: 1, filter: { maxBp: 10000 } })
    assert(!s4.players.p1.field.spirits.some((x) => x.instanceId === irma4.instanceId), "Lv2では耐性が働かず破壊される")
}

console.log("=== 5. BSC31-043 & 044: F31-7（CardPick.familyExclude）＆召喚時オープン ===")
{
    // 5a. 043-1: 召喚時3枚オープン→ダブルビビッド1枚を手札へ・残り2枚破棄
    const s = game("c043-e1")
    s.players.p1.deck = [VANILLA, C044, VANILLA, VANILLA]
    const f = put(s, "p1", C043, 1)
    fireSummonTrigger(s, "p1", f)
    assert(s.players.p1.hand.includes(C044), "043-1でダブルビビッド1枚を手札に加える")
    assert(s.players.p1.trashCards.length === 2, `残り2枚は破棄（実際: ${s.players.p1.trashCards.length}）`)

    // 5b. 043-2: Lv3アタック時、自身を手札に戻して手札の制服なしフォーミュリア（X04）を無償召喚。手札に制服版（C043）があってもX04だけが出る
    const s2 = game("c043-e2-ok")
    const f2 = put(s2, "p1", C043, 3) // Lv3
    s2.players.p1.hand = [C043, X04]
    handleAction(s2, "p1", { type: "nextPhase" })
    handleAction(s2, "p1", { type: "attack", instanceId: f2.instanceId })
    assert(!s2.players.p1.field.spirits.some((x) => x.instanceId === f2.instanceId), "043自身は手札に戻る")
    assert(s2.players.p1.field.spirits.some((x) => x.cardId === X04), "制服なしのX04が無償召喚される")
    assert(s2.players.p1.hand.filter((id) => id === C043).length === 2, "手札の制服版と戻した自身は手札に残る")

    // 5c. 043-2: 手札に制服版（C043）しかないときは召喚対象が無く不発（自身を戻しても制服版は出ない）
    const s3 = game("c043-e2-only-uniform")
    const f3 = put(s3, "p1", C043, 3)
    s3.players.p1.hand = [C043]
    handleAction(s3, "p1", { type: "nextPhase" })
    handleAction(s3, "p1", { type: "attack", instanceId: f3.instanceId })
    assert(!s3.players.p1.field.spirits.some((x) => x.cardId === C043 && x.instanceId !== f3.instanceId), "制服版（C043）は召喚されない")
    assert(s3.players.p1.field.spirits.length === 0 || s3.players.p1.field.spirits[0]?.instanceId === f3.instanceId, "新たなスピリットは出ない")

    // 5d. 043-2: Lv2では発揮しない
    const s4 = game("c043-e2-lv2")
    const f4 = put(s4, "p1", C043, 2) // Lv2
    s4.players.p1.hand = [X04]
    handleAction(s4, "p1", { type: "nextPhase" })
    handleAction(s4, "p1", { type: "attack", instanceId: f4.instanceId })
    assert(s4.players.p1.field.spirits.some((x) => x.instanceId === f4.instanceId) && !s4.players.p1.field.spirits.some((x) => x.cardId === X04), "043-2はLv2では発揮しない")

    // 5e. 044-1 & 044-2: 召喚時オープン＋Lv2アタック時、自身を手札に戻してX05を無償召喚（Lv1は不発）
    const s5 = game("c044-e1")
    s5.players.p1.deck = [C043, VANILLA, VANILLA, VANILLA]
    const g5 = put(s5, "p1", C044, 1)
    fireSummonTrigger(s5, "p1", g5)
    assert(s5.players.p1.hand.includes(C043) && s5.players.p1.trashCards.length === 2, "044-1でダブルビビッド1枚を手札へ・残り破棄")

    const s6 = game("c044-e2-ok")
    const g6 = put(s6, "p1", C044, 3) // Lv2 (3コア)
    s6.players.p1.hand = [C044, X05]
    handleAction(s6, "p1", { type: "nextPhase" })
    handleAction(s6, "p1", { type: "attack", instanceId: g6.instanceId })
    assert(!s6.players.p1.field.spirits.some((x) => x.instanceId === g6.instanceId), "044自身は手札に戻る")
    assert(s6.players.p1.field.spirits.some((x) => x.cardId === X05), "制服なしのX05が無償召喚される")
    assert(s6.players.p1.hand.filter((id) => id === C044).length === 2, "制服版044は手札に残る")

    const s7 = game("c044-e2-lv1")
    const g7 = put(s7, "p1", C044, 1) // Lv1
    s7.players.p1.hand = [X05]
    handleAction(s7, "p1", { type: "nextPhase" })
    handleAction(s7, "p1", { type: "attack", instanceId: g7.instanceId })
    assert(s7.players.p1.field.spirits.some((x) => x.instanceId === g7.instanceId) && !s7.players.p1.field.spirits.some((x) => x.cardId === X05), "044-2はLv1では発揮しない")
}

// =========================================================================
// 6. BSC31-045［学園制服］アリス（F31-8: thenOnlyIfSourceOnField）
// =========================================================================
console.log("=== 6. BSC31-045: F31-8（reviveOnDestroy.thenOnlyIfSourceOnField / Q12200） ===")
{
    const C045 = "BSC31-045"
    const C043 = "BSC31-043" // 制服あり
    const C033 = "BSC31-033" // 制服なし

    // 6a. 別の系統:制服スピリットが相手の効果で破壊→手札に戻り、アリスが場に残っているので1枚ドロー
    const s = game("c045-other-uniform")
    s.players.p1.deck = [VANILLA, VANILLA, VANILLA]
    put(s, "p1", C045, 1)
    const u = put(s, "p1", C043, 1)
    const handBefore = s.players.p1.hand.length
    destroySpirit(s, "p1", u.instanceId, "destroy", { sourcePid: "p2", sourceType: "spirit" })
    assert(s.players.p1.hand.includes(C043), "045-1: 別の制服スピリットは手札に戻る")
    assert(s.players.p1.hand.length === handBefore + 2, `045-1: アリスが場に残っているので手札戻り+1ドロー（実際: ${s.players.p1.hand.length - handBefore}）`)

    // 6b. Q12200: アリス自身が相手の効果で破壊→手札に戻るが、場から離れているのでドローしない
    const s2 = game("c045-self-destroy")
    s2.players.p1.deck = [VANILLA, VANILLA, VANILLA]
    const a2 = put(s2, "p1", C045, 1)
    const handBefore2 = s2.players.p1.hand.length
    destroySpirit(s2, "p1", a2.instanceId, "destroy", { sourcePid: "p2", sourceType: "spirit" })
    assert(s2.players.p1.hand.includes(C045), "045-1: アリス自身も手札に戻る")
    assert(s2.players.p1.hand.length === handBefore2 + 1, `045-1(Q12200): アリス自身は場から離れたためドローしない（実際: ${s2.players.p1.hand.length - handBefore2}）`)

    // 6c. アリスが2体いて、アリスAが破壊されたとき、場に残るアリスBの効果を選べば1枚ドローする（対話モード）
    const s3 = game("c045-two-copies-pick-other", true)
    s3.players.p1.deck = [VANILLA, VANILLA, VANILLA]
    const a3 = put(s3, "p1", C045, 1)
    const b3 = put(s3, "p1", C045, 1)
    const handBefore3 = s3.players.p1.hand.length
    destroySpirit(s3, "p1", a3.instanceId, "destroy", { sourcePid: "p2", sourceType: "spirit" })
    assert(s3.pendingChoice !== null && s3.pendingChoice !== undefined, "045-1: 2体いると対話確認が出る")
    // 1回目: A の効果の確認が出たら断り、B の効果の確認で承認する（順序に依存しないよう分岐）
    let safety = 0
    while (s3.pendingChoice && safety++ < 6) {
        if (s3.pendingChoice.reviveConfirm) {
            const useThis = s3.pendingChoice.reviveConfirm.sourceInstanceId === b3.instanceId
            const yesOpt = (s3.pendingChoice.options ?? [])[0]
            handleAction(s3, "p1", { type: "resolveChoice", ...(useThis && yesOpt !== undefined ? { option: yesOpt } : {}) })
        } else if (s3.pendingChoice.kind === "option" && (s3.pendingChoice.options ?? []).length > 0) {
            const opts = s3.pendingChoice.options ?? []
            const pick = opts[opts.length - 1]!
            handleAction(s3, "p1", { type: "resolveChoice", option: pick })
        } else {
            break
        }
    }
    assert(!s3.pendingChoice, "045-1: 2体ケースの選択完了")
    assert(s3.players.p1.hand.includes(C045), "045-1: アリスAが手札に戻る")
    assert(s3.players.p1.field.spirits.some((x) => x.instanceId === b3.instanceId), "045-1: アリスBは場に残る")
    assert(s3.players.p1.hand.length === handBefore3 + 2, `045-1: 場に残るアリスBの効果なら1枚ドローする（実際: ${s3.players.p1.hand.length - handBefore3}）`)

    // 6d. 対話モードで「戻さない」を選んだらそのままトラッシュへ行きドローもしない
    const s4 = game("c045-decline", true)
    s4.players.p1.deck = [VANILLA, VANILLA, VANILLA]
    put(s4, "p1", C045, 1)
    const u4 = put(s4, "p1", C043, 1)
    const handBefore4 = s4.players.p1.hand.length
    destroySpirit(s4, "p1", u4.instanceId, "destroy", { sourcePid: "p2", sourceType: "spirit" })
    assert(s4.pendingChoice?.reviveConfirm !== undefined, `045-1: 対話確認が出る（実際: ${s4.pendingChoice?.kind}）`)
    handleAction(s4, "p1", { type: "resolveChoice" })
    assert(!s4.pendingChoice, "045-1: 断った後 pendingChoice が解消")
    assert(s4.players.p1.trashCards.includes(C043), "045-1: 断ったらトラッシュへ行く")
    assert(s4.players.p1.hand.length === handBefore4, "045-1: 断ったらドローしない")

    // 6e. バトル破壊・自分の効果破壊・制服なしの破壊では発揮しない
    const s5 = game("c045-non-triggers")
    s5.players.p1.deck = [VANILLA, VANILLA, VANILLA]
    put(s5, "p1", C045, 1)
    const uBattle = put(s5, "p1", C043, 1)
    const uOwn = put(s5, "p1", C043, 1)
    const noUniform = put(s5, "p1", C033, 1)
    const handBefore5 = s5.players.p1.hand.length
    destroySpirit(s5, "p1", uBattle.instanceId, "destroy", { sourcePid: "p2", bpCompare: true })
    destroySpirit(s5, "p1", uOwn.instanceId, "destroy", { sourcePid: "p1", sourceType: "spirit" })
    destroySpirit(s5, "p1", noUniform.instanceId, "destroy", { sourcePid: "p2", sourceType: "spirit" })
    assert(s5.players.p1.hand.length === handBefore5, "045-1: バトル破壊・自効果破壊・制服なしは手札に戻らずドローもしない")
    assert(s5.players.p1.trashCards.length === 3, "045-1: 3体ともトラッシュへ行く")
}

console.log("すべてのチェックに合格しました 🎉（part1970）")
