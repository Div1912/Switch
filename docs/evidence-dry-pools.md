# Evidence: real pools that ran dry

A part of [SWITCH](../README.md). Everything here was read from Stellar Mainnet. Nothing was sent.

**What we asked:** when a pool has no cash and a borrower pays back, who gets the money, and how fast?

**What we call dry:** the cash free to withdraw is under 1% of the savings. That is savings minus loans, for USDC.

## YieldBlox, February 22, 2026

The pool held $7.02M of USDC savings. This followed [an attack](https://blocksec.com/blog/yieldblox-dao-incident-on-stellar-oracle-misconfiguration-enabled-a-10m-drain) that used a false price.

| | |
|---|---|
| Time we looked at | 01:41:07 to 02:26:43 UTC, [ledgers 61341200](https://stellar.expert/explorer/public/ledger/61341200) to [61341665](https://stellar.expert/explorer/public/ledger/61341665) |
| Dry in that time | 2,571 seconds, about 43 minutes |
| Least cash free to withdraw | [$21.79, at 01:52:11](https://stellar.expert/explorer/public/ledger/61341314) |
| Repaid | $599,407, in 9 repayments by 2 accounts. Both had taken over loans in liquidations |
| Withdrawn | $959,062, in 32 withdrawals by 12 accounts |
| New savings | $101,419 |

Every repayment, and the next withdrawal by someone else:

| Time (UTC) | Repaid | Who withdrew next | They took | Seconds after |
|---|---|---|---|---|
| [01:52:35](https://stellar.expert/explorer/public/tx/76f8150585324f6921a7c7bb1df393b2a9eafab0bc121265ff1c30361063e1db) | $18,135.94 | `GB5F…XHNB` | $10,000.00 | 17 |
| [02:19:17](https://stellar.expert/explorer/public/tx/2cda85c8d01389ea83c477c1b8a29eea3a3cc6c54cec75c9b53946b27f376a6a) | $17,435.50 | `GB7O…TKQB` | $8,219.34 | 51 |
| [02:21:39](https://stellar.expert/explorer/public/tx/79ffef8884774394649a2212ac61cd888dfa976938c21a9e56b2112b4be02bb4) | $5,000.00 | `GB4J…REFH` | $9,999.00 | 82 |
| [02:23:19](https://stellar.expert/explorer/public/tx/940b307a0f4b2511673bb0792a25756c3610d0fb7939c136d7a837e881f666e7) | $227,088.60 | `GB4J…REFH` | $100,000.00 | 30 |
| [02:23:30](https://stellar.expert/explorer/public/tx/147edb58e3f4dba021573a5acd03e3fcbdeb2ad8abe8592cb4e20c09b758748a) | $113,410.77 | the same withdrawal | | 19 |
| [02:23:36](https://stellar.expert/explorer/public/tx/51e55f2f592ef30b6f3925600206ef20ff70d55e14d523503ef0b69fbab8dcb4) | $0.02 | the same withdrawal | | 13 |
| [02:24:42](https://stellar.expert/explorer/public/tx/b41d2f910b1a883c96343e667c60014e035ce177c829162e28420a7ada3c2469) | $147,268.61 | `GB7K…OBV6` | $21,513.36 | 53 |
| [02:24:54](https://stellar.expert/explorer/public/tx/608e0a48a69c4ad1f8788eb86014b407dba82e40349f78fc4a17dbb4d4e55bc8) | $27,852.49 | the same withdrawal | | 41 |
| [02:26:43](https://stellar.expert/explorer/public/tx/980244f49e82d019f92ca1d68bd2f2efc8d91c1caa5210beca7e40789e73ce2e) | $43,215.06 | `GD6K…ZZQT` | $37,640.22 | 70 |

Not in the table: five seconds after repaying $227,088.60, the same account withdrew its own $113,410.77, and repaid it six seconds later.

**What it shows.** After every repayment somebody else withdrew within a minute and a half. Most of them took less than had been repaid, so the next one did not get all of it. The pool keeps no queue: whoever asks first is paid.

## Blend Fixed v2.1, November 2 to December 6, 2026

The pool was small then, about $37,000 to $53,000 of USDC savings. It ran dry ten times:

| | Began (UTC) | Lasted | Least cash free | Ended by |
|---|---|---|---|---|
| 1 | Nov 2, 07:36 | 4 h 33 min | $0.01 | a deposit |
| 2 | Nov 2, 12:38 | 24 min | none | a deposit |
| 3 | Nov 10, 15:28 | 27 min | $260.71 | a deposit |
| 4 | Nov 10, 22:03 | 1 h 28 min | $162.28 | a deposit |
| 5 | Nov 30, 14:29 | 45 s | $90.02 | a deposit |
| 6 | Dec 3, 06:51 | 3 h 4 min | $58.69 | [a repayment of $353.85](https://stellar.expert/explorer/public/tx/3a6efb88564af6a981768ef2edee41962eac486a657ec295a8f1ec3c4e7849a8) |
| 7 | Dec 3, 11:15 | 8 min | $0.02 | deposits: $721.30 by the saver who had emptied it, $100 by another |
| 8 | Dec 4, 20:10 | 15 s | $0.01 | the same saver putting their own money back |
| 9 | Dec 6, 12:10 | 70 s | $208.54 | the same saver putting their own money back |
| 10 | Dec 6, 12:19 | 52 min | $416.83 | a deposit |

**What it shows.** Small pools run dry often. Deposits ended nine of the ten spells. In six of them the money came from other savers, in two it was the same saver's own, and in one it was both. A repayment ended one. A way out that only borrowers can take would have helped little, so [a new saver](./leave-together.md#a-new-saver) can take an offer too, from the app's Save screen.

## Would a signed way out have been worth taking?

We replayed the spells with offers of up to 2%, and asked what the discount was worth to the people who brought the money. Money that its owner took out and put back is left out.

| Spell | Lasted | Money brought | 2% in 1 hour | in 6 hours | in 1 day | in 1 week |
|---|---|---|---|---|---|---|
| February 22 | 43 min | $481,444.74 | 1.43%, $6,876.64 | 0.24%, $1,146.11 | 0.06%, $286.53 | 0.01%, $40.93 |
| 1 | 4 h 33 min | $1,401.02 | 2.00%, $28.02 | 1.52%, $21.25 | 0.38%, $5.31 | 0.05%, $0.76 |
| 2 | 24 min | $48,687.54 | 0.79%, $384.09 | 0.13%, $64.02 | 0.03%, $16.00 | 0.00%, $2.29 |
| 3 | 27 min | $500.00 | 0.89%, $4.43 | 0.15%, $0.74 | 0.04%, $0.18 | 0.01%, $0.03 |
| 4 | 88 min | $528.65 | 2.00%, $10.57 | 0.49%, $2.58 | 0.12%, $0.64 | 0.02%, $0.09 |
| 5 | 45 s | $8,796.06 | 0.03%, $2.20 | 0.00%, $0.37 | 0.00%, $0.09 | 0.00%, $0.01 |
| 6 | 3 h 4 min | $685.82 | 2.00%, $13.72 | 1.02%, $7.01 | 0.26%, $1.75 | 0.04%, $0.25 |
| 7 | 8 min | $100.00 | 0.26%, $0.26 | 0.04%, $0.04 | 0.01%, $0.01 | 0.00%, nothing |
| 8 | 15 s | $0.68 | 0.01%, nothing | 0.00%, nothing | 0.00%, nothing | 0.00%, nothing |
| 9 | 70 s | $0.00 | 0.04%, nothing | 0.01%, nothing | 0.00%, nothing | 0.00%, nothing |
| 10 | 52 min | $1,000.00 | 1.72%, $17.22 | 0.29%, $2.87 | 0.07%, $0.72 | 0.01%, $0.10 |

- **For a short spell, a day is too slow.** On February 22 a discount that needs a day would have reached 0.06%. One that needs an hour would have reached 1.43%, about $6,900 on the money that came. So the app lets a saver choose from an hour to a week.
- **In most of the small spells it was not worth the trouble at any speed.** Few dollars came, or the pool was dry for seconds.
- **This is the most it could have been.** It assumes that the pool was shown to be dry at once, that the savers had signed offers for all of that money, and that it came at the end of the spell. Nobody knows if those people would have come sooner, or at all.

[`offers.py`](./evidence/offers.py) does the replay from `results.json`, offline.

## The same pool now

Read on December 31, 2026, ledger 66281926:

| | |
|---|---|
| USDC saved | $28.58M |
| Cash in the pool | $4.77M |
| [Largest holder](https://stellar.expert/explorer/public/contract/CBOOMLVN6JY5AZT523EBAKLXJBNTZHXXLQEBPOKQEXC7WSC474325NBB) | $14.45M |
| [Second largest](https://stellar.expert/explorer/public/contract/CCSPXH3TNN72F5V6N44XT3BMGH6ZO7REUEJOFLFH6AGES2HGCGESW7YF) | $13.06M |

Both holders are contracts. The second is the fee vault of a savings app, so many people can stand behind it. Neither could take everything out that day. We do not know whether they want to. The total and the cash change all the time: `npm run cash` reads them live.

## How we read it

1. [`scan.py`](./evidence/scan.py) reads the public Stellar ledger files, the `aws-public-blockchain` dataset of AWS Open Data, one file per ledger, and keeps every transaction that touches the pool.
2. [`tl.py`](./evidence/tl.py) turns events and pool state into plain values. Run alone, it prints a timeline.
3. [`analyze.py`](./evidence/analyze.py) works out cash, repayments and the next withdrawal, and writes [`results.json`](./evidence/results.json).
4. [`offers.py`](./evidence/offers.py) replays the spells with signed offers.

To repeat it, with Python, `pyarrow` and `urllib3`, and no keys:

```bash
cd docs/evidence
python3 -I scan.py yb      # 3,151 ledgers of YieldBlox
python3 -I scan.py v21     # the ledgers around the ten spells
python3 analyze.py
```

The two scans write about 15 MB of raw files, which are not in the repo.

## Limits of this evidence

- **Two pools, one asset.** It proves no rule for others.
- **We cannot see who wanted to leave.** We found no refused USDC withdrawal on chain during these dry spells. That can mean that nobody asked, or that their app said no before anything was sent.
- **The two repayers were busy on both sides.** Both also withdrew savings, and one repaid $113,410.77 six seconds after withdrawing the same amount. So not all of the $599,407 was fresh money.
- **Free cash is savings minus loans.** The pool's token balance is a little higher, because it holds some money that is not savings.
- **SWITCH was not there.** We do not claim that those borrowers would have taken anyone's offer.
- **For the ten spells we read the ledgers around them,** not every ledger between November 2 and December 6. The spells came from an earlier look at the pool's history.
- [Earn Guard](https://github.com/Dydex/earnguard/blob/main/docs/evidence.md) found the dry spells of both pools before us. It looked for savers who were refused in the longest spells and found none.
