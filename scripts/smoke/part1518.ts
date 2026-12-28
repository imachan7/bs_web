// smoke パート1518（BSC20_24 u33：BSC23-042〜047・N11 手札のカード自身のキーワード反応召喚・F44 同じチーム軸）
import {
    answerCoreLevel,
    assert,
    createGame,
    createInstance,
    effectiveBp,
    getCard,
    handleAction,
    refreshLevelAsOverrides,
    runTurnStart,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import { attachBrave } from "../../server/src/logic/EffectModules"

const OUGI = "BSC23-042" // 桜戦華の扇（黄・ブレイヴ・コスト4）
const KANZASHI = "BSC23-043" // 星華のかんざし（黄・ブレイヴ・コスト4）
const TROPHY = "BSC23-044" // 戦国トロフィー（黄・ブレイヴ・コスト5）
const MAIN_STAGE = "BSC23-045" // 戦国フェス メインステージ（黄・ネクサス・コスト3）
const ABS_STAGE = "BSC23-046" // 熱響のアブソリューツステージ（黄・ネクサス・コスト3）
const SH_STAGE = "BSC23-047" // 夢幻のシャイニーハーツステージ（黄・ネクサス・コスト3）

const RAN = "BSC23-002" // ［微笑み小町］ラン・ブレイセア（黄・コスト5・詩姫/衣装・シャイニーハーツ・soloPart）
const SAIKA_PLAIN = "BSC23-004" // サイカ・ウンディーネ（黄・コスト0・詩姫/私服・シャイニーハーツ・onstage）
const SAIKA_COSTUME = "BSC23-005" // ［蒼き歌姫］サイカ・ウンディーネ（黄・コスト3・詩姫/衣装・シャイニーハーツ）
const HILDA_PLAIN = "BSC16-010" // ヒルダ・マーガレット（黄・コスト0・詩姫/私服・アブソリューツ）
const HILDA_COSTUME = "BSC16-011" // ［パペットアイドル］ヒルダ・マーガレット（黄・コスト6・詩姫/衣装・アブソリューツ）
const SPINO = "BS01-015" // スピノアックス（赤・コスト4・地竜・チーム無し）
const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ）
const OPP_NEXUS = "BS01-102" // 主無き古城（紫・ネクサス・コスト3）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(OUGI).name === "桜戦華の扇" && getCard(OUGI).type === "brave", "OUGI確認")
    assert(getCard(KANZASHI).name === "星華のかんざし" && getCard(KANZASHI).type === "brave", "KANZASHI確認")
    assert(getCard(TROPHY).name === "戦国トロフィー" && getCard(TROPHY).type === "brave", "TROPHY確認")
    assert(getCard(MAIN_STAGE).name === "戦国フェス メインステージ" && getCard(MAIN_STAGE).type === "nexus", "MAIN_STAGE確認")
    assert(getCard(ABS_STAGE).name === "熱響のアブソリューツステージ" && getCard(ABS_STAGE).type === "nexus", "ABS_STAGE確認")
    assert(getCard(SH_STAGE).name === "夢幻のシャイニーハーツステージ" && getCard(SH_STAGE).type === "nexus", "SH_STAGE確認")
    assert(getCard(RAN).name === "［微笑み小町］ラン・ブレイセア" && getCard(RAN).cost === 5, "RAN確認")
    assert(getCard(SAIKA_PLAIN).name === "サイカ・ウンディーネ" && getCard(SAIKA_PLAIN).cost === 0, "SAIKA_PLAIN確認")
    assert(getCard(SAIKA_COSTUME).name === "［蒼き歌姫］サイカ・ウンディーネ", "SAIKA_COSTUME確認")
    assert(getCard(HILDA_PLAIN).name === "ヒルダ・マーガレット", "HILDA_PLAIN確認")
    assert(getCard(HILDA_COSTUME).name === "［パペットアイドル］ヒルダ・マーガレット", "HILDA_COSTUME確認")
    assert(getCard(SPINO).name === "スピノアックス" && getCard(SPINO).cost === 4, "SPINO確認")
}

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "yellow", p2: "purple" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.players.p1.reserve = 10
    s.players.p2.reserve = 10
    s.players.p1.deck = Array.from({ length: 40 }, () => VANILLA)
    s.players.p2.deck = Array.from({ length: 40 }, () => VANILLA)
    return s
}

function putSpirit(s: GameState, pid: PlayerId, cardId: string, cores = 1) {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function putNexus(s: GameState, pid: PlayerId, cardId: string, cores = 0) {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.nexuses.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function putCombined(s: GameState, pid: PlayerId, hostCardId: string, braveCardId: string, cores = 1) {
    const host = putSpirit(s, pid, hostCardId, cores)
    const brave = createInstance(braveCardId, s.turn, 0)
    attachBrave(s, pid, host, brave)
    refreshLevelAsOverrides(s)
    return { host, brave }
}

console.log("=== 1. N11（BSC23-043-1）動く：自分のオンステージで手札の星華のかんざしを対話ありで2枚順次召喚（合体＋単体） ===")
{
    const s = game("n11-ok", true)
    const saika = putSpirit(s, "p1", SAIKA_PLAIN, 1)
    const host = putSpirit(s, "p1", RAN, 1)
    s.players.p1.hand = [SAIKA_COSTUME, KANZASHI, KANZASHI]
    handleAction(s, "p1", { type: "nextPhase" })
    assert(s.phase === "attack", "アタックステップに入った")
    const err = handleAction(s, "p1", { type: "activateAbility", instanceId: saika.instanceId, effectId: "BSC23-004-e1" })
    assert(err === null, `オンステージ起動成功: ${err}`)

    // オンステージの対象選択・置くコア選択を処理して星華のかんざし確認まで進める
    let guard = 0
    while (s.pendingChoice && !s.pendingChoice.handFreeSummon && guard < 10) {
        guard++
        const pc = s.pendingChoice
        if (pc.kind === "card") handleAction(s, pc.pid, { type: "resolveChoice", cardIndex: pc.cardIndices?.[0] ?? 0 })
        else if (pc.kind === "option") handleAction(s, pc.pid, { type: "resolveChoice", option: pc.options![0]! })
        else if (pc.kind === "target") handleAction(s, pc.pid, { type: "resolveChoice", instanceId: pc.candidates[0]! })
    }
    // 1枚目の星華のかんざし確認 → 召喚する → RAN に合体
    assert(s.pendingChoice?.handFreeSummon?.cardId === KANZASHI, "1枚目の星華のかんざし確認が出た")
    handleAction(s, "p1", { type: "resolveChoice", option: s.pendingChoice!.options![0]! })
    assert(s.pendingChoice?.kind === "target" && s.pendingChoice.candidates.includes(host.instanceId), "1枚目の合体先選択が出た")
    handleAction(s, "p1", { type: "resolveChoice", instanceId: host.instanceId })
    answerCoreLevel(s, "p1") // 直接合体でも置くコアを選ぶ（#2358）

    // 2枚目の星華のかんざし確認 → 召喚する → 単体（合体しない）→ 置くコア選択
    assert(s.pendingChoice?.handFreeSummon?.cardId === KANZASHI, "2枚目の星華のかんざし確認が出た")
    handleAction(s, "p1", { type: "resolveChoice", option: s.pendingChoice!.options![0]! })
    if (s.pendingChoice?.kind === "target") handleAction(s, "p1", { type: "resolveChoice" })
    if (s.pendingChoice?.kind === "option") handleAction(s, "p1", { type: "resolveChoice", option: s.pendingChoice.options![0]! })

    assert(s.pendingChoice === null, "選択待ちがすべて完了した")
    assert((host.braveRefs?.length ?? 0) === 1, "1枚目がRANに合体した")
    assert(s.players.p1.field.spirits.some((sp) => sp.cardId === KANZASHI), "2枚目がスピリット状態で召喚された")
    assert(!s.players.p1.hand.includes(KANZASHI), "手札の星華のかんざし2枚とも召喚された")
}

console.log("=== 2. N11（BSC23-043-1）動かない：断れば手札に残る・相手のオンステージでは不発 ===")
{
    const s = game("n11-decline", true)
    const saika = putSpirit(s, "p1", SAIKA_PLAIN, 1)
    s.players.p1.hand = [SAIKA_COSTUME, KANZASHI]
    handleAction(s, "p1", { type: "nextPhase" })
    handleAction(s, "p1", { type: "activateAbility", instanceId: saika.instanceId, effectId: "BSC23-004-e1" })
    let guard = 0
    while (s.pendingChoice && !s.pendingChoice.handFreeSummon && guard < 10) {
        guard++
        const pc = s.pendingChoice
        if (pc.kind === "card") handleAction(s, pc.pid, { type: "resolveChoice", cardIndex: pc.cardIndices?.[0] ?? 0 })
        else if (pc.kind === "option") handleAction(s, pc.pid, { type: "resolveChoice", option: pc.options![0]! })
        else if (pc.kind === "target") handleAction(s, pc.pid, { type: "resolveChoice", instanceId: pc.candidates[0]! })
    }
    assert(s.pendingChoice?.handFreeSummon?.cardId === KANZASHI, "確認が出た")
    handleAction(s, "p1", { type: "resolveChoice" })
    assert(s.players.p1.hand.includes(KANZASHI), "断ったので手札に残った")
    assert(!s.players.p1.field.spirits.some((sp) => sp.cardId === KANZASHI), "場に出ていない")

    // 相手ターンで相手がオンステージしても p1 の手札は反応しない
    const s2 = game("n11-opp", false)
    s2.turnPlayer = "p2"
    s2.phase = "attack"
    const oppSaika = putSpirit(s2, "p2", SAIKA_PLAIN, 1)
    s2.players.p2.hand = [SAIKA_COSTUME]
    s2.players.p1.hand = [KANZASHI]
    const err2 = handleAction(s2, "p2", { type: "activateAbility", instanceId: oppSaika.instanceId, effectId: "BSC23-004-e1" })
    assert(err2 === null, `相手のオンステージ起動成功: ${err2}`)
    assert(s2.players.p1.hand.includes(KANZASHI), "相手のオンステージでは自分の星華のかんざしは召喚されない")
}

console.log("=== 3. F44 TargetFilter（BSC23-042-1）動く／動かない（ソウルコアあり） ===")
{
    // 動く：シャイニーハーツ合体アタック→ソウルコアをトラッシュへ→同チームの別スピリット回復
    const s = game("f44-042-ok", false)
    const { host } = putCombined(s, "p1", RAN, OUGI, 2)
    s.players.p1.soulCore = { zone: "instance", instanceId: host.instanceId }
    const sameTeam = putSpirit(s, "p1", SAIKA_COSTUME, 1)
    sameTeam.isRested = true
    const diffTeam = putSpirit(s, "p1", HILDA_COSTUME, 1)
    diffTeam.isRested = true
    handleAction(s, "p1", { type: "nextPhase" })
    handleAction(s, "p1", { type: "attack", instanceId: host.instanceId })
    assert((s.players.p1.soulCore as { zone: string } | undefined)?.zone === "trash", "ソウルコアがトラッシュへ移動した")
    assert(!sameTeam.isRested, "同じチームの別スピリットが回復した")
    assert(diffTeam.isRested === true, "違うチームのスピリットは回復しない")

    // 動かない：チーム無しスピリット合体中（Q20941）
    const s2 = game("f44-042-noteam", false)
    const { host: host2 } = putCombined(s2, "p1", SPINO, OUGI, 2)
    s2.players.p1.soulCore = { zone: "instance", instanceId: host2.instanceId }
    const ally2 = putSpirit(s2, "p1", SAIKA_COSTUME, 1)
    ally2.isRested = true
    handleAction(s2, "p1", { type: "nextPhase" })
    handleAction(s2, "p1", { type: "attack", instanceId: host2.instanceId })
    assert(s2.players.p1.soulCore?.zone === "instance", "チーム無し合体時はソウルコアを払えない")
    assert(ally2.isRested === true, "回復しない")

    // 動かない：同じチームの他スピリットがいない（違うチームのみ）
    const s3 = game("f44-042-nodest", false)
    const { host: host3 } = putCombined(s3, "p1", RAN, OUGI, 2)
    s3.players.p1.soulCore = { zone: "instance", instanceId: host3.instanceId }
    const diff3 = putSpirit(s3, "p1", HILDA_COSTUME, 1)
    diff3.isRested = true
    handleAction(s3, "p1", { type: "nextPhase" })
    handleAction(s3, "p1", { type: "attack", instanceId: host3.instanceId })
    assert(s3.players.p1.soulCore?.zone === "instance", "同チーム候補がいなければ払えない")
    assert(diff3.isRested === true, "違うチームは回復しない")
}

console.log("=== 4. F44 TargetFilter（BSC23-043-2）動く／動かない（aura + excludeSelf） ===")
{
    const s = game("f44-043-ok", false)
    const { host } = putCombined(s, "p1", RAN, KANZASHI, 1)
    const sameTeam = putSpirit(s, "p1", SAIKA_COSTUME, 1)
    const diffTeam = putSpirit(s, "p1", HILDA_COSTUME, 1)
    // RAN Lv1(3000) + KANZASHI brave(3000) + aura self(3000) = 9000（excludeSelf で二重加算されない）
    assert(effectiveBp(s, "p1", host) === 9000, `合体ホストはBP9000（実際:${effectiveBp(s, "p1", host)}）`)
    assert(effectiveBp(s, "p1", sameTeam) === 6000, `同チームはBP+3000で6000（実際:${effectiveBp(s, "p1", sameTeam)}）`)
    assert(effectiveBp(s, "p1", diffTeam) === 5000, `別チームは上がらず5000（実際:${effectiveBp(s, "p1", diffTeam)}）`)

    // チーム無しスピリットと合体中でもホスト自身はBP+3000（Q20943）
    const s2 = game("f44-043-noteam", false)
    const { host: spino } = putCombined(s2, "p1", SPINO, KANZASHI, 1)
    const other = putSpirit(s2, "p1", SAIKA_COSTUME, 1)
    assert(effectiveBp(s2, "p1", spino) === 9000, `チーム無しホストもBP+3000で9000（実際:${effectiveBp(s2, "p1", spino)}）`)
    assert(effectiveBp(s2, "p1", other) === 3000, `他スピリットは上がらない（実際:${effectiveBp(s2, "p1", other)}）`)

    // 非合体（スピリット状態）ではBP+3000は効かない
    const s3 = game("f44-043-uncombined", false)
    putSpirit(s3, "p1", KANZASHI, 1)
    const other3 = putSpirit(s3, "p1", SAIKA_COSTUME, 1)
    assert(effectiveBp(s3, "p1", other3) === 3000, "非合体中はBP+3000しない")
}

console.log("=== 5. F44 CardPick（BSC23-045-2）動く／動かない ===")
{
    // 動く：Lv2・自分メインに私服のシャイニーハーツ召喚 → トラッシュの衣装シャイニーハーツ回収
    const s = game("f44-045-ok", false)
    putNexus(s, "p1", MAIN_STAGE, 1) // Lv2
    s.players.p1.trashCards = [SAIKA_COSTUME, HILDA_COSTUME]
    s.players.p1.hand = [SAIKA_PLAIN]
    const err = handleAction(s, "p1", { type: "summon", handIndex: 0 })
    assert(err === null, `私服召喚成功: ${err}`)
    assert(s.players.p1.hand.includes(SAIKA_COSTUME), "同じチームの衣装が手札に戻った")
    assert(s.players.p1.trashCards.includes(HILDA_COSTUME), "違うチームの衣装はトラッシュに残った")

    // 動かない：Lv1では発揮しない
    const s2 = game("f44-045-lv1", false)
    putNexus(s2, "p1", MAIN_STAGE, 0) // Lv1
    s2.players.p1.trashCards = [SAIKA_COSTUME]
    s2.players.p1.hand = [SAIKA_PLAIN]
    handleAction(s2, "p1", { type: "summon", handIndex: 0 })
    assert(!s2.players.p1.hand.includes(SAIKA_COSTUME), "Lv1では回収しない")

    // 動かない：別チームの私服召喚では戻せない
    const s3 = game("f44-045-diff", false)
    putNexus(s3, "p1", MAIN_STAGE, 1) // Lv2
    s3.players.p1.trashCards = [SAIKA_COSTUME]
    s3.players.p1.hand = [HILDA_PLAIN]
    handleAction(s3, "p1", { type: "summon", handIndex: 0 })
    assert(!s3.players.p1.hand.includes(SAIKA_COSTUME), "違うチームの衣装は戻せない")
}

console.log("=== 6. 既存の器カード確認（BSC23-044 / BSC23-046 / BSC23-047） ===")
{
    // BSC23-044：詩姫合体アタックでBP+5000＋相手ネクサス1つをデッキの下へ
    const s44 = game("card-044", false)
    const { host } = putCombined(s44, "p1", RAN, TROPHY, 1)
    putNexus(s44, "p2", OPP_NEXUS, 0)
    handleAction(s44, "p1", { type: "nextPhase" })
    handleAction(s44, "p1", { type: "attack", instanceId: host.instanceId })
    // RAN Lv1(3000) + TROPHY brave(5000) + attack aura(5000) = 13000
    assert(effectiveBp(s44, "p1", host) === 13000, `アタック中BP13000（実際:${effectiveBp(s44, "p1", host)}）`)
    assert(s44.players.p2.field.nexuses.length === 0, "相手のネクサスがデッキの下へ戻った")

    // BSC23-044 動かない：詩姫でないスピリット合体中はネクサスを戻さない
    const s44b = game("card-044-no", false)
    const { host: spino } = putCombined(s44b, "p1", SPINO, TROPHY, 1)
    putNexus(s44b, "p2", OPP_NEXUS, 0)
    handleAction(s44b, "p1", { type: "nextPhase" })
    handleAction(s44b, "p1", { type: "attack", instanceId: spino.instanceId })
    assert(effectiveBp(s44b, "p1", spino) === 13000, "非詩姫でもBP+5000は効く")
    assert(s44b.players.p2.field.nexuses.length === 1, "非詩姫合体時はネクサスを戻さない")

    // BSC23-046：Lv2アタックステップにソロパート持ちアタックで相手スピリット疲労
    const s46 = game("card-046", false)
    putNexus(s46, "p1", ABS_STAGE, 1) // Lv2
    const ran = putSpirit(s46, "p1", RAN, 1)
    const opp = putSpirit(s46, "p2", VANILLA, 1)
    handleAction(s46, "p1", { type: "nextPhase" })
    handleAction(s46, "p1", { type: "attack", instanceId: ran.instanceId })
    assert(opp.isRested === true, "ソロパート持ちアタックで相手スピリットが疲労した")

    // BSC23-047：Lv2自分アタックステップにソウルコアありのソロパート持ちがBP+10000
    const s47 = game("card-047", false)
    putNexus(s47, "p1", SH_STAGE, 1) // Lv2
    const ranWithSoul = putSpirit(s47, "p1", RAN, 1)
    const ranNoSoul = putSpirit(s47, "p1", RAN, 1)
    s47.players.p1.soulCore = { zone: "instance", instanceId: ranWithSoul.instanceId }
    handleAction(s47, "p1", { type: "nextPhase" })
    assert(effectiveBp(s47, "p1", ranWithSoul) === 13000, `ソウルコアありソロパートはBP+10000で13000（実際:${effectiveBp(s47, "p1", ranWithSoul)}）`)
    assert(effectiveBp(s47, "p1", ranNoSoul) === 3000, `ソウルコア無しソロパートは上がらず3000（実際:${effectiveBp(s47, "p1", ranNoSoul)}）`)
}

console.log("すべてのチェックに合格しました 🎉（part1518）")
