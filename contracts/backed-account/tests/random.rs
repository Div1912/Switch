//! Random days in the life of an account on Blend's own code. A seeded generator makes every run the same, so a failure
//! prints a seed and a step that reproduce it.
//!
//! After every step, whether the call went through or was refused:
//!  1. earned pay is in cash: for every promise `0 <= available <= cash`, and `drawn <= held <= total`;
//!  2. the sums kept by the contract match the promises, and the contract holds at least the cash it owes;
//!  3. what a payee could draw never goes down unless they drew it themselves;
//!  4. a call by the owner that went through left the account covered 1.30 times at the prices of that moment.
//! At the end the price falls by 95%, the pool is frozen, and every payee still draws all they earned.
//! `the_random_days_really_do_something` fails if the calls stop going through and the rest would pass on nothing.
mod common;
use common::*;
use soroban_sdk::testutils::Ledger;

/// xorshift64*: tiny and seeded.
struct Rng(u64);
impl Rng {
    fn next(&mut self) -> u64 {
        self.0 ^= self.0 >> 12;
        self.0 ^= self.0 << 25;
        self.0 ^= self.0 >> 27;
        self.0.wrapping_mul(0x2545_F491_4F6C_DD1D)
    }
    fn up_to(&mut self, n: i128) -> i128 {
        (self.next() % (n as u64 + 1)) as i128
    }
}

#[derive(Default, Debug)]
struct Done {
    calls: [u32; 14],
    paid: i128,
    refused: u32,
}

fn run(seed: u64, steps: u32, done: &mut Done) {
    let s = setup(20_000, 2_000);
    let mut r = Rng(seed);
    let (mut time, mut price) = (NOW, U);
    let (mut pays, mut limits): (Vec<u32>, Vec<u32>) = (vec![], vec![]);
    s.mint(&s.usdc, &s.shop, 1_000_000 * U);
    s.mint(&s.xlm, &s.owner, 1_000_000 * U);
    let people = [s.ana.clone(), s.bob.clone()];
    for step in 0..steps {
        let before: Vec<i128> = pays.iter().map(|id| s.account.pay(id).available).collect();
        time += r.up_to(6 * DAY as i128) as u64;
        // Mostly small moves, sometimes a jump, between $0.30 and $3.
        let change = if r.up_to(9) == 0 { 700 + r.up_to(500) } else { 960 + r.up_to(80) };
        price = (price * change / 1_000).clamp(3 * U / 10, 3 * U);
        s.at(time, price);
        let who = &people[r.up_to(1) as usize];
        let pick = |list: &[u32], r: &mut Rng| if list.is_empty() { 0 } else { list[r.up_to(list.len() as i128 - 1) as usize] };
        let kind = r.up_to(13) as usize;
        let (mut drew, mut by_owner) = (None, false);
        let ok = match kind {
            0 => {
                by_owner = true;
                let start = time + r.up_to(20 * DAY as i128) as u64 - if r.up_to(3) == 0 { 0 } else { (5 * DAY).min(time - NOW) };
                let end = start + r.up_to(120) as u64 * DAY;
                let watcher = if r.up_to(1) == 0 { None } else { Some(s.shop.clone()) };
                let got = s.account.try_open_pay(who, &watcher, &(1 + r.up_to(400 * U)), &start, &end, &(DAY * (1 + r.up_to(30) as u64)), &(r.up_to(3) == 0));
                if let Ok(Ok(id)) = &got { pays.push(*id); }
                got.is_ok()
            }
            1 => {
                by_owner = true;
                let got = s.account.try_grant_limit(who, &(1 + r.up_to(200 * U)), &(time + 1 + r.up_to(60 * DAY as i128) as u64));
                if let Ok(Ok(id)) = &got { limits.push(*id); }
                got.is_ok()
            }
            2 => { by_owner = true; s.account.try_withdraw_collateral(&(1 + r.up_to(600 * U))).is_ok() }
            3 => { by_owner = true; s.account.try_borrow(&s.owner, &(1 + r.up_to(300 * U))).is_ok() }
            4 => s.account.try_deposit_collateral(&(1 + r.up_to(300 * U))).is_ok(),
            5 => s.account.try_repay(&s.shop, &(1 + r.up_to(300 * U))).is_ok(),
            6 => {
                let id = pick(&pays, &mut r);
                let most = s.account.try_pay(&id).ok().map_or(0, |v| v.unwrap().available);
                let amount = 1 + r.up_to(most + most / 5);
                let ok = s.account.try_draw(&id, &s.lender, &amount).is_ok();
                assert_eq!(ok, amount <= most, "seed {seed} step {step}: a draw works exactly up to what is shown");
                if ok { drew = Some(id); done.paid += amount; }
                ok
            }
            7 => { let id = pick(&pays, &mut r); s.account.try_top_up(&id).is_ok() }
            8 => {
                let id = pick(&pays, &mut r);
                s.account.try_pay(&id).is_ok_and(|v| s.account.try_secure(&v.unwrap().pay.payee, &id).is_ok())
            }
            9 => s.account.try_stop_pay(&pick(&pays, &mut r)).is_ok(),
            10 => {
                let id = pick(&pays, &mut r);
                r.up_to(3) == 0 && s.account.try_release(&id).is_ok()
            }
            11 => s.account.try_fund(&s.shop, &pick(&pays, &mut r), &(1 + r.up_to(100 * U))).is_ok(),
            12 => s.account.try_close_limit(&pick(&limits, &mut r)).is_ok(),
            _ => {
                let id = pick(&limits, &mut r);
                if r.up_to(3) == 0 { s.account.try_revoke_limit(&id).is_ok() } else { s.account.try_spend(&id, &s.lender, &(1 + r.up_to(80 * U))).is_ok() }
            }
        };
        if ok { done.calls[kind] += 1 } else { done.refused += 1 }
        s.check_books(&pays, &limits);
        for (id, was) in pays.iter().zip(before) {
            assert!(drew == Some(*id) || s.account.pay(id).available >= was, "seed {seed} step {step}: earned pay went down");
        }
        let a = s.account.account();
        if ok && by_owner { assert!(a.cover >= 13_000_000, "seed {seed} step {step}: cover {} after call {kind}", a.cover); }
        s.env.cost_estimate().budget().reset_unlimited();
    }
    s.env.ledger().set_timestamp(time + 365 * DAY);
    s.oracle.set(&s.xlm, &(price / 20));
    s.pool.set_status(&4);
    for id in &pays {
        let v = s.account.pay(id);
        if v.available > 0 { s.account.draw(id, &s.lender, &v.available); }
    }
    s.check_books(&pays, &limits);
}

#[test]
fn random_days_never_break_a_rule() {
    let mut done = Done::default();
    for seed in 1..=12u64 { run(seed.wrapping_mul(0x9E37_79B9_7F4A_7C15), 60, &mut done); }
    println!("{done:?}");
}

#[test]
fn the_random_days_really_do_something() {
    let mut done = Done::default();
    for seed in 1..=8u64 { run(seed.wrapping_mul(0x9E37_79B9_7F4A_7C15), 60, &mut done); }
    assert!(done.calls.iter().all(|n| *n > 0) && done.refused > 0 && done.paid > 100 * U, "{done:?}");
}
