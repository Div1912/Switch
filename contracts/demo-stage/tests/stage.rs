//! The whole demo as the page and `npm run demo:pay` play it, with the built WASM of every contract when it is there.
use backed_account::{Alarm, BackedAccountClient, Error};
use demo_stage::{blend_pool, DemoStage, DemoStageClient, Hashes};
use demo_world::DemoWorldClient;
use soroban_sdk::{testutils::{Address as _, Ledger}, token::StellarAssetClient, Address, BytesN, Env};

const U: i128 = 10_000_000;
const MINUTE: u64 = 60;

fn wasm(env: &Env, name: &str) -> Option<BytesN<32>> {
    let target = std::env::var("CARGO_TARGET_DIR").unwrap_or("../../target".into());
    let code = std::fs::read(format!("{target}/wasm32v1-none/release/{name}.wasm")).ok()?;
    Some(env.deployer().upload_contract_wasm(code.as_slice()))
}

#[test]
fn the_demo_plays_from_start_to_end() {
    let env = Env::default();
    env.mock_all_auths();
    env.ledger().set_timestamp(1_700_000_000);
    let (Some(world), Some(account)) = (wasm(&env, "demo_world"), wasm(&env, "backed_account")) else {
        assert!(std::env::var("CI").is_err(), "CI builds the contracts first");
        return println!("skipped: run `stellar contract build` first");
    };
    let pool = env.deployer().upload_contract_wasm(blend_pool::WASM);
    let who = || Address::generate(&env);
    let (director, boss, worker) = (who(), who(), who());
    let xlm = env.register_stellar_asset_contract_v2(who()).address();
    StellarAssetClient::new(&env, &xlm).mint(&boss, &(10_000 * U));

    env.cost_estimate().budget().reset_unlimited();
    let stage = DemoStageClient::new(&env, &env.register(DemoStage, (director, boss.clone(), xlm, U / 10, Hashes { pool, world })));
    let show = |what: &str| {
        let r = env.cost_estimate().resources();
        println!("{what}: {} instructions, {} bytes of memory, {} entries written", r.instructions, r.mem_bytes, r.write_entries);
    };
    let a = BackedAccountClient::new(&env, &stage.open(&account));
    show("open");
    let dollars = DemoWorldClient::new(&env, &stage.stage().world);

    a.deposit_collateral(&(7_000 * U)); // $700, carries 393.75, covers 302 with 1.30
    let now = env.ledger().timestamp();
    let id = a.open_pay(&worker, &None, &(300 * U), &now, &(now + 3 * MINUTE), &MINUTE, &false);
    show("open_pay");
    assert_eq!((a.pay(&id).cash, a.account().alarm), (100 * U, Alarm::Calm));
    assert!(a.try_withdraw_collateral(&(2_000 * U)).is_err());
    assert_eq!(a.try_grant_limit(&boss, &(100 * U), &(now + MINUTE)), Err(Ok(soroban_sdk::Error::from_contract_error(Error::NotCovered as u32))));

    stage.price(&(U * 86 / 1_000)); // 14% down
    assert_eq!(a.account().alarm, Alarm::Price);
    a.top_up(&id);
    show("top_up");
    stage.price(&(U / 100)); // 90% down
    stage.leave(&0_3000000);
    assert_eq!(a.account().alarm, Alarm::Blocked);
    stage.freeze();
    env.ledger().set_timestamp(now + 3 * MINUTE);
    a.draw(&id, &worker, &(300 * U));
    show("draw");
    assert_eq!(dollars.balance(&worker), 300 * U);
}
