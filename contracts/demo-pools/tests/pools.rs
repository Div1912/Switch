//! The demo as the page and `npm run demo:together` play it, with the built WASM of every contract when it is there.
use demo_pools::{blend_pool, DemoPools, DemoPoolsClient};
use demo_world::DemoWorldClient;
use soroban_sdk::{testutils::{Address as _, Ledger}, token::StellarAssetClient, vec, Address, BytesN, Env, Vec};
use way_out::{types::{Door, How, Move}, Offer, WayOutClient};

const U: i128 = 10_000_000;

fn wasm(env: &Env, name: &str) -> Option<BytesN<32>> {
    let target = std::env::var("CARGO_TARGET_DIR").unwrap_or("../../target".into());
    let code = std::fs::read(format!("{target}/wasm32v1-none/release/{name}.wasm")).ok()?;
    Some(env.deployer().upload_contract_wasm(code.as_slice()))
}

#[test]
fn everybody_leaves_a_dry_and_frozen_pool() {
    let env = Env::default();
    env.mock_all_auths();
    env.ledger().set_timestamp(1_700_000_000);
    env.ledger().set_sequence_number(1_000);
    let (Some(world), Some(way), Some(till)) = (wasm(&env, "demo_world"), wasm(&env, "way_out"), wasm(&env, "way_out_till")) else {
        assert!(std::env::var("CI").is_err(), "CI builds the contracts first");
        return println!("skipped: run `stellar contract build` first");
    };
    let pool = env.deployer().upload_contract_wasm(blend_pool::WASM);
    let who = || Address::generate(&env);
    let show = |what: &str| {
        let r = env.cost_estimate().resources();
        println!("{what}: {} instructions, {} bytes of memory, {} entries written, {} bytes written", r.instructions, r.mem_bytes, r.write_entries, r.write_bytes);
    };
    // The two contracts name each other, so the second address is worked out before the first is made.
    let (d1, d2) = (env.deployer().with_address(who(), BytesN::from_array(&env, &[1; 32])), env.deployer().with_address(who(), BytesN::from_array(&env, &[2; 32])));
    let till_id = d2.deployed_address();
    let way = WayOutClient::new(&env, &d1.deploy_v2(way, (till_id,)));
    d2.deploy_v2(till, (way.address.clone(),));

    let (director, leo) = (who(), who());
    let savers = [(who(), 200 * U), (who(), 200 * U), (who(), 100 * U)];
    let xlm = env.register_stellar_asset_contract_v2(who()).address();
    StellarAssetClient::new(&env, &xlm).mint(&leo, &(10_000 * U));
    env.cost_estimate().disable_resource_limits();
    env.cost_estimate().budget().reset_unlimited();
    let demo = DemoPoolsClient::new(&env, &env.register(DemoPools, (director, xlm.clone(), U / 5, pool, world)));
    show("build");
    demo.open(&Vec::from_array(&env, savers.clone()));
    show("open");
    let p = demo.pools();
    let (dry, dollars) = (blend_pool::Client::new(&env, &p.dry), DemoWorldClient::new(&env, &p.world));
    let ask = |asset: &Address, amount, request_type| blend_pool::Request { address: asset.clone(), amount, request_type };
    for (saver, amount) in &savers {
        dry.submit(saver, saver, saver, &vec![&env, ask(&p.world, *amount, 0)]);
    }
    dry.submit(&leo, &leo, &leo, &vec![&env, ask(&xlm, 6_000 * U, 2), ask(&p.world, 500 * U, 4)]);
    dollars.transfer(&leo, &soroban_sdk::MuxedAddress::from(who()), &(500 * U));
    demo.run_dry();
    show("run_dry");
    assert_eq!(dollars.balance(&p.dry), U);
    for (saver, amount) in &savers {
        assert!(dry.try_submit(saver, saver, saver, &vec![&env, ask(&p.world, *amount, 1)]).is_err());
    }

    let mut offers = vec![&env];
    for (saver, amount) in &savers {
        offers.push_back(Offer {
            seller: saver.clone(), door: Door::Blend(p.dry.clone(), false), asset: p.world.clone(), amount: *amount, start: 1_000, end: 1_200,
            rise: 100, max_discount_bps: 200, id: 1,
        });
    }
    way.mark(&offers);
    show("mark");
    env.ledger().set_sequence_number(1_050); // half of the rise
    let all = Move { from: p.dry.clone(), to: p.open.clone(), repay: 501 * U, collateral: xlm, withdraw: 6_000 * U, deposit: 6_000 * U };
    assert_eq!(way.take(&offers, &leo, &How::Move(all), &0), 5 * U);
    show("take");
    assert_eq!(savers.map(|(saver, _)| dollars.balance(&saver)), [198 * U, 198 * U, 99 * U]);
    assert!(dry.get_positions(&leo).liabilities.is_empty() && dry.get_positions(&leo).collateral.is_empty());
}
