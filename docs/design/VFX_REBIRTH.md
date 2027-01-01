# 《転醒》の演出

2027-01-01 Claude。ユーザー「前半終わったらてんせいの演出もつくろう」。**見た目（§1）は案で、まだ決まっていない。試作のコマ送りと動きを見せ、ユーザーが決めてから入れる。**
作り方と守ることは《煌臨》と同じ（`VFX_GRANDWALKER_KOURIN.md` §3・§4）。

## 1. 見せ方（案）

| 場面 | 動き | 長さ |
| :-- | :-- | :-- |
| 《転醒》して場に残った | ①カードが縦の軸で半回転する（表の絵が細くなって消え、裏の絵が開く）②開いた瞬間に、裏の色の光が縁から広がる ③「《転醒》裏の名前」の札 | 1.6秒 |
| 《六天転醒》 | 上と同じ動き。札は「《六天転醒》」、光は6色を順に | 1.6秒 |
| スピリットから創界神ネクサスへ | 半回転しながら、スピリットの列からネクサスの列へ移る（置き場所が変わるので、元の場所に残さない） | 1.6秒 |
| コアが足りず消滅した | ①だけ（裏が開いた瞬間に光が消える）→ いつもの消滅の演出 | 0.6秒＋消滅 |
| カウントが増えた | ボイドの側から光の粒が1つ、カウントの帯へ飛び、数字が切り替わる（帯の光り方は今のまま） | 0.4秒 |
| 【根幻回帰】 | 逆向きの半回転（裏 → 表）。札は「【根幻回帰】表の名前」 | 1.2秒 |

- 「裏返す」効果（《転醒》ではない。BS52-RV006 など）は、回転だけで札は出さない
- 同時に2枚以上が裏返ることは無い（《転醒》は同時に1枚）。「裏返す」効果で続けて裏返るときは、1枚ずつ

## 2. 出来事（サーバー → 画面）

`GameEvent` に3つ足す。画面が盤面の差から推し量ると、召喚や場を離れたことと取り違える。

```ts
| { seq: number; type: "flip"; pid: PlayerId; cause: FlipCause; fromCardId: string; toCardId: string; cardName: string; instanceId: string; result: "stayed" | "vanished" }
| { seq: number; type: "countUp"; pid: PlayerId; amount: number; total: number; sourceInstanceId: string | null }
| { seq: number; type: "kongenKaiki"; pid: PlayerId; fromCardId: string; toCardId: string; cardName: string; fromInstanceId: string; toInstanceId: string }

type FlipCause = { kind: "rebirth"; name: "転醒" | "六天転醒" | "零転醒" } | { kind: "effect" } // effect＝《転醒》ではない「裏返す」効果
```

- `flip` は `flipCard`（裏返す唯一の入口）で、残ったか消滅したかが決まった後に1回だけ出す。ブレイヴの分離の選択で中断して再開したときも、1回だけ
- `instanceId` は裏返った後も同じ。スピリットから創界神ネクサス・通常ネクサスへ置き場（`field.grandwalkers` / `field.nexuses`）が移る場合も `turnToBack` が同一の `CardInstance` を移すため `instanceId` は変わらない
- `countUp` は `addCount`（増やす唯一の入口）で、実際に増えた数が1以上のときだけ。《転醒》で増えたときは、裏返ったカードの番号を `sourceInstanceId` に入れる
- `kongenKaiki` は、表のネクサスを配置し終えたときに出す。コストを払えず配置できなかったときは出さない
- 公開されている情報だけを載せる。相手の手札・デッキの両面カードは出さない

## 3. 順番

`flip`（①）→ `countUp` → 転醒時効果の札、の順に流れるように `seq` を付ける。《神託》（裏が創界神ネクサスのとき）は、その後。
