// smoke パート1091（SD19 赤 010・X01 アルティメット：処理順の表 SD19_PLAN_red.md の「テスト」欄。期待値役が効果文だけから書いた）
import { getCard } from "./helpers"
import { scenario } from "./scenario"
import { ESPA, LOWU, NOISE, R4, U010, UX01, VAN, redSpiritConditionScenes, uTriggerScenes, verify, verifySD19 } from "./sd19red"

console.log("=== 前提: カードの機械確認 ===")
verifySD19()
verify(U010, "アルティメット・マ・グー", "ultimate", 6, "red")
verify(UX01, "アルティメット・ジークフリード", "ultimate", 6, "red")
verify(ESPA, "刀剣魚エスパーダ", "spirit", 4, "red")

console.log("=== 010-1 召喚条件：自分の赤スピリット1体以上 ===")
redSpiritConditionScenes(U010, "アルティメット・マ・グー", 6)

// ---- 010-2 召喚時（Lv3 で召喚する。Lv4 で召喚する盤面は、置くコアの数の選択が絡むので作らない） ----
const ign010 = new RegExp(`${NOISE.source}|^自分\\.アルティメット・マ・グー\\.(疲労|コア|Lv|BP)$`)
const HEAD010 = ["自分.手札: アルティメット・マ・グー → なし", "自分.アルティメット・マ・グー.場所: なし → アルティメット"]
const summon010 = (t: Parameters<Parameters<typeof scenario>[0]["steps"]>[0]): void => t.act("me", { type: "summon", handIndex: 0 })

console.log("=== 010-2 動く：Lv3 の召喚時、BP6000以下の相手のスピリット1体を破壊する ===")
scenario({
    name: "sd19-010-2-destroy",
    start: { me: { spirits: [{ card: VAN }], hand: [U010] }, opp: { spirits: [{ card: R4, cores: 3 }] } },
    steps: summon010,
    expect: [...HEAD010, "相手.ワイアーム.場所: フィールド → なし", "相手.トラッシュ: なし → ワイアーム"],
    ignore: ign010,
})

console.log("=== 010-2 動かない：BP7000の相手のスピリットと相手のアルティメット（BP2000）しかいなければ不発 ===")
scenario({
    name: "sd19-010-2-bp7000",
    start: { me: { spirits: [{ card: VAN }], hand: [U010] }, opp: { spirits: [{ card: ESPA, cores: 3 }], ultimates: [{ card: LOWU }] } },
    steps: summon010,
    expect: HEAD010,
    ignore: ign010,
})

console.log("=== 010-3 Uトリガー（Lv4：3コア。コスト5の札でヒット。Lv3 では行わない） ===")
uTriggerScenes({ ult: U010, name: "アルティメット・マ・グー", hitCost: 5, cores: 3, noTriggerCores: 1 })

console.log("=== X01-1 召喚条件：自分の赤スピリット1体以上 ===")
redSpiritConditionScenes(UX01, "アルティメット・ジークフリード", 6)

console.log("=== X01-2 Uトリガー（Lv3：1コア。コスト5の札でヒット） ===")
uTriggerScenes({ ult: UX01, name: "アルティメット・ジークフリード", hitCost: 5, cores: 1 })
console.log("=== X01-2 Uトリガー（Lv4：3コアでも行う） ===")
uTriggerScenes({ ult: UX01, name: "アルティメット・ジークフリード", hitCost: 5, cores: 3, suffix: "-lv4" })
console.log("=== X01-2 Uトリガー（Lv5：5コアでも行う） ===")
uTriggerScenes({ ult: UX01, name: "アルティメット・ジークフリード", hitCost: 5, cores: 5, suffix: "-lv5" })

// ---- X01-3 フラッシュ【真・覚醒】 ----
// 効果の id は実装側が決めるので、データから引く（まだ無ければ e3 と推測）
const awakenId = (): string => getCard(UX01).effects?.find((e) => e.kind === "activated")?.id ?? `${UX01}-e3`
const NAME = "アルティメット・ジークフリード"
const SPIRIT = "ロクケラトプス"
const ignOpp = /^相手\.|トラッシュのコア|リザーブ/ // アタックで動く相手のデッキ・トラッシュ（Uトリガー）は本題でない
const attackAndWait = (t: Parameters<Parameters<typeof scenario>[0]["steps"]>[0]): void => {
    t.act("me", { type: "attack", instanceId: t.id(NAME) })
    t.act("opp", { type: "pass" }) // 防御側が先に譲る
}
const activate = (t: Parameters<Parameters<typeof scenario>[0]["steps"]>[0]): void => t.act("me", { type: "activateAbility", instanceId: t.id(NAME), effectId: awakenId() })

console.log("=== X01-3 動く：Lv4 のアタック中、自分のスピリットのコア1個を置いて BP+3000 ===")
scenario({
    name: "sd19-X01-3-once",
    start: { phase: "attack", me: { ultimates: [{ card: UX01, cores: 3 }], spirits: [{ card: VAN, cores: 2 }] } },
    steps(t) {
        attackAndWait(t)
        activate(t)
    },
    expect: [`自分.${NAME}.疲労: false → true`, `自分.${NAME}.コア: 3 → 4`, `自分.${NAME}.BP: 14000 → 17000`, `自分.${SPIRIT}.コア: 2 → 1`, `自分.${SPIRIT}.Lv: 2 → 1`, `自分.${SPIRIT}.BP: 3000 → 1000`],
    ignore: ignOpp,
})

console.log("=== X01-3 動く：フラッシュの順番が来るたびに何度でも発揮できる（2回目も） ===")
scenario({
    name: "sd19-X01-3-twice",
    start: { phase: "attack", me: { ultimates: [{ card: UX01, cores: 3 }], spirits: [{ card: VAN, cores: 3 }] } },
    steps(t) {
        attackAndWait(t)
        activate(t)
        t.act("opp", { type: "pass" })
        activate(t)
    },
    expect: [`自分.${NAME}.疲労: false → true`, `自分.${NAME}.コア: 3 → 5`, `自分.${NAME}.Lv: 4 → 5`, `自分.${NAME}.BP: 14000 → 26000`, `自分.${SPIRIT}.コア: 3 → 1`, `自分.${SPIRIT}.Lv: 3 → 1`, `自分.${SPIRIT}.BP: 4000 → 1000`],
    ignore: ignOpp,
})

console.log("=== X01-3 動く：コア1個だけのスピリットのコアを置くと、そのスピリットは消滅する ===")
scenario({
    name: "sd19-X01-3-vanish",
    start: { phase: "attack", me: { ultimates: [{ card: UX01, cores: 3 }], spirits: [{ card: VAN, cores: 1 }] } },
    steps(t) {
        attackAndWait(t)
        activate(t)
    },
    expect: [`自分.${NAME}.疲労: false → true`, `自分.${NAME}.コア: 3 → 4`, `自分.${NAME}.BP: 14000 → 17000`, `自分.${SPIRIT}.場所: フィールド → なし`, `自分.トラッシュ: なし → ${SPIRIT}`],
    ignore: ignOpp,
})

console.log("=== X01-3 動かない：Lv3 では発揮できない ===")
scenario({
    name: "sd19-X01-3-lv3",
    start: { phase: "attack", me: { ultimates: [{ card: UX01, cores: 1 }], spirits: [{ card: VAN, cores: 2 }] } },
    steps(t) {
        attackAndWait(t)
        t.actRejected("me", { type: "activateAbility", instanceId: t.id(NAME), effectId: awakenId() })
    },
    expect: [`自分.${NAME}.疲労: false → true`],
    ignore: ignOpp,
})

console.log("=== X01-3 動かない：自分のスピリットがいなければ（コアが置けないので）発揮できない ===")
scenario({
    name: "sd19-X01-3-no-spirit",
    start: { phase: "attack", me: { ultimates: [{ card: UX01, cores: 3 }] } },
    steps(t) {
        attackAndWait(t)
        t.actRejected("me", { type: "activateAbility", instanceId: t.id(NAME), effectId: awakenId() })
    },
    expect: [`自分.${NAME}.疲労: false → true`],
    ignore: ignOpp,
})

console.log("=== X01-3 動かない：アタック中でなければ（メインステップでは）発揮できない ===")
scenario({
    name: "sd19-X01-3-not-attacking",
    start: { me: { ultimates: [{ card: UX01, cores: 3 }], spirits: [{ card: VAN, cores: 2 }] } },
    steps(t) {
        t.actRejected("me", { type: "activateAbility", instanceId: t.id(NAME), effectId: awakenId() })
    },
    expect: [],
})

console.log("すべてのチェックに合格しました 🎉（part1091）")
