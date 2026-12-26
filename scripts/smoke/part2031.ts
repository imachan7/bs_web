// smoke パート2031（カードプールルール：判定・共有リンクの往復・上限検証・同名重複時の連番）
import { loadAllBanlists } from "../../data/loadBanlists"
import {
    CARD_POOL_LINK_LIMITS,
    decodeCardPoolRuleLink,
    encodeCardPoolRuleLink,
    uniqueRuleName,
} from "../../public/src/deck/logic/cardPoolLink"
import { cardPoolMark, cardPoolProblems, type CardPoolRule } from "../../shared/rules/cardPool"
import { NO_REGULATION, setBanlists } from "../../shared/rules/regulation"
import { assert, asyncPart, getCard } from "./helpers"

setBanlists(loadAllBanlists())

const ROKU = "BS01-002" // ロクケラトプス（第一弾〜超星・BS01）
const GRIP = "BS01-030" // グリプ・ハンズ（第一弾〜超星・BS01）
const LAMP = "BS12-083" // マジックランプ（星座編・BS12）
const STORM = "BS14-100" // ストームアタック（覇王編・BS14・烈火伝編で制限1）

async function main(): Promise<void> {
    console.log("=== 前提: カードの機械確認 ===")
    {
        assert(getCard(ROKU).name === "ロクケラトプス", "ROKUはロクケラトプス")
        assert(getCard(GRIP).name === "グリプ・ハンズ", "GRIPはグリプ・ハンズ")
        assert(getCard(LAMP).name === "マジックランプ", "LAMPはマジックランプ")
        assert(getCard(STORM).name === "ストームアタック", "STORMはストームアタック")
    }

    console.log("=== 1. 動く場面（時代外・商品外・禁止・制限1・制限2・重複時は厳しいほう） ===")
    {
        const rule: CardPoolRule = {
            regulation: { from: 0, to: 5, banlist: true }, // 第一弾〜超星〜烈火伝編（禁止・制限あり）
            sets: ["BS01", "BS14"],
            banned: ["ロクケラトプス"],
            limits: [
                { name: "グリプ・ハンズ", max: 2 },
                { name: "ストームアタック", max: 2 }, // 烈火伝編の制限1と重なる → 厳しいほう（制限1）
            ],
        }

        assert(cardPoolMark(ROKU, rule) === "banned", "独自禁止は banned")
        assert(cardPoolMark(GRIP, rule) === "limit2", "独自制限2は limit2")
        assert(cardPoolMark(LAMP, rule) === "out", "許可されていない商品は out")
        assert(cardPoolMark(STORM, rule) === "limit1", "時代の制限1と独自の制限2が重なったら厳しいほうの limit1")

        const problems = cardPoolProblems({ [ROKU]: 1, [GRIP]: 3, [LAMP]: 1, [STORM]: 2 }, rule)
        assert(problems.length === 4, `問題が4件出ること（実際: ${problems.length}件: ${problems.join(" / ")}）`)
        assert(problems.some((p) => p.includes("ロクケラトプス") && p.includes("禁止")), "独自禁止を検出")
        assert(problems.some((p) => p.includes("グリプ・ハンズ") && p.includes("制限カード＜2＞")), "独自制限2を検出")
        assert(problems.some((p) => p.includes("マジックランプ") && p.includes("使えない商品")), "商品外を検出")
        assert(problems.some((p) => p.includes("ストームアタック") && p.includes("制限カード＜1＞")), "重複時は時代の制限1を検出")
    }

    console.log("=== 2. 動かない場面（ルールを満たすデッキ・空ルールでは問題なし） ===")
    {
        const rule: CardPoolRule = {
            regulation: { from: 0, to: 5, banlist: true },
            sets: ["BS01", "BS14"],
            banned: ["ロクケラトプス"],
            limits: [{ name: "グリプ・ハンズ", max: 2 }],
        }
        const okProblems = cardPoolProblems({ [GRIP]: 2, [STORM]: 1 }, rule)
        assert(okProblems.length === 0, `条件内のデッキは0件（実際: ${okProblems.join(" / ")}）`)

        const emptyRule: CardPoolRule = { regulation: NO_REGULATION, sets: null, banned: [], limits: [] }
        assert(cardPoolMark(ROKU, emptyRule) === null, "空ルールでは札なし")
        assert(cardPoolProblems({ [ROKU]: 3, [LAMP]: 3, [STORM]: 3 }, emptyRule).length === 0, "空ルールでは0件")
    }

    console.log("=== 3. 共有リンク：往復で同じルールになる ===")
    {
        const rule: CardPoolRule = {
            regulation: { from: 1, to: 5, banlist: true },
            sets: ["BS10", "BS14"],
            banned: ["ロクケラトプス"],
            limits: [{ name: "グリプ・ハンズ", max: 2 }],
        }
        const payload = await encodeCardPoolRuleLink("大会ルールA", rule)
        const decoded = await decodeCardPoolRuleLink(`/deck.html#r=${payload}`)
        assert(decoded !== null, "正しいリンクは復号できる")
        assert(decoded?.name === "大会ルールA", "名前が一致")
        assert(JSON.stringify(decoded?.rule) === JSON.stringify(rule), "ルールの中身が完全一致")
    }

    console.log("=== 4. 共有リンク：壊れたリンク・上限を超えたリンクは断る ===")
    {
        assert((await decodeCardPoolRuleLink("#r=1.!!!")) === null, "壊れた base64url は拒否")
        assert((await decodeCardPoolRuleLink("#r=2.AAAA")) === null, "未対応の版は拒否")
        assert((await decodeCardPoolRuleLink("#r=1.AAAA")) === null, "壊れた圧縮データは拒否")

        const baseRule: CardPoolRule = { regulation: NO_REGULATION, sets: null, banned: [], limits: [] }
        const overName = await encodeCardPoolRuleLink("あ".repeat(CARD_POOL_LINK_LIMITS.maxNameLength + 1), baseRule)
        assert((await decodeCardPoolRuleLink(`#r=${overName}`)) === null, "名前41文字は拒否")

        const overCards = await encodeCardPoolRuleLink("カード上限超え", {
            regulation: NO_REGULATION,
            sets: null,
            banned: Array.from({ length: 200 }, (_, i) => `カードB${i}`),
            limits: Array.from({ length: 101 }, (_, i) => ({ name: `カードL${i}`, max: 1 })),
        })
        assert((await decodeCardPoolRuleLink(`#r=${overCards}`)) === null, "禁止・制限合計301件は拒否")

        const overSets = await encodeCardPoolRuleLink("商品上限超え", {
            regulation: NO_REGULATION,
            sets: Array.from({ length: CARD_POOL_LINK_LIMITS.maxSets + 1 }, (_, i) => `BS${i + 1}`),
            banned: [],
            limits: [],
        })
        assert((await decodeCardPoolRuleLink(`#r=${overSets}`)) === null, "商品301件は拒否")

        const emptySets = await encodeCardPoolRuleLink("商品0件", {
            regulation: NO_REGULATION,
            sets: [],
            banned: [],
            limits: [],
        })
        assert((await decodeCardPoolRuleLink(`#r=${emptySets}`)) === null, "商品0件配列は拒否")
    }

    console.log("=== 5. 同名ルールは (2) / (3) になる ===")
    {
        assert(uniqueRuleName("大会ルール", []) === "大会ルール", "重複なしはそのまま")
        assert(uniqueRuleName("大会ルール", ["大会ルール"]) === "大会ルール (2)", "同名ありは (2)")
        assert(uniqueRuleName("大会ルール", ["大会ルール", "大会ルール (2)"]) === "大会ルール (3)", "(2) もあれば (3)")
    }

    console.log("すべてのチェックに合格しました 🎉（part2031）")
}

asyncPart(main())
