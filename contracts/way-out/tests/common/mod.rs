//! Two Blend V2 pools with the code that is on Mainnet. Pool A is dry: 1,000 saved by three savers, 989 lent out. Pool B
//! has cash. The savers and the borrower are accounts with real ed25519 keys, so the tests can sign for real.
#![allow(dead_code)]
use ed25519_dalek::{Signer, SigningKey};
use soroban_sdk::{
    auth::Context,
    contract, contractimpl, contracttype,
    crypto::Hash,
    testutils::{Address as _, Ledger},
    token::{StellarAssetClient, TokenClient},
    vec,
    xdr::{self, Limits, WriteXdr},
    Address, Bytes, BytesN, Env, IntoVal, String, Symbol, TryIntoVal, Val, Vec,
};
use way_out::{
    types::{Door, How, Move},
    Offer, WayOut, WayOutClient,
};
use way_out_till::{Till, TillClient};

pub mod pool {
    soroban_sdk::contractimport!(
        file = "../blend-wasm/pool_v2.0.0.wasm",
        sha256 = "a41fc53d6753b6c04eb15b021c55052366a4c8e0e21bc72700f461264ec1350e"
    );
}
pub mod fee_vault {
    soroban_sdk::contractimport!(
        file = "../blend-wasm/fee_vault_mainnet.wasm",
        sha256 = "24fd221dfdc1f29a69eb7840f0ef7c6b91addd7503b46893560b5a2b56f6c765"
    );
}

pub const U: i128 = 10_000_000;

// ---------- what the pools need around them ----------
#[contracttype]
pub struct PoolBackstopData {
    pub blnd: i128,
    pub q4w_pct: i128,
    pub shares: i128,
    pub token_spot_price: i128,
    pub tokens: i128,
    pub usdc: i128,
}
#[contract]
pub struct Backstop;
#[contractimpl]
impl Backstop {
    pub fn pool_data(_env: Env, _pool: Address) -> PoolBackstopData {
        PoolBackstopData { blnd: 500_000 * U, q4w_pct: 0, shares: 1, token_spot_price: U, tokens: 1, usdc: 500_000 * U }
    }
}
#[contracttype]
pub enum Asset {
    Stellar(Address),
    Other(Symbol),
}
#[contracttype]
pub struct PriceData {
    pub price: i128,
    pub timestamp: u64,
}
#[contract]
pub struct Oracle;
#[contractimpl]
impl Oracle {
    pub fn decimals(_env: Env) -> u32 {
        7
    }
    pub fn lastprice(env: Env, _asset: Asset) -> Option<PriceData> {
        Some(PriceData { price: U, timestamp: env.ledger().timestamp() })
    }
}

// ---------- people with keys ----------
/// An account that accepts one ed25519 signature over the network's own payload.
#[contract]
pub struct Person;
#[contractimpl]
impl Person {
    pub fn __constructor(env: Env, seed: u32) {
        env.storage().instance().set(&0u32, &seed);
    }
    pub fn seed(env: Env) -> u32 {
        env.storage().instance().get(&0u32).unwrap()
    }
    #[allow(non_snake_case)]
    pub fn __check_auth(env: Env, payload: Hash<32>, signature: BytesN<64>, _calls: Vec<Context>) {
        let public = BytesN::from_array(&env, &key(Self::seed(env.clone())).verifying_key().to_bytes());
        env.crypto().ed25519_verify(&public, &payload.into(), &signature);
    }
}
fn key(seed: u32) -> SigningKey {
    SigningKey::from_bytes(&[seed as u8; 32])
}

pub type Call = xdr::SorobanAuthorizedInvocation;
/// One call a person agrees to, with the calls under it.
pub fn call(contract: &Address, name: &str, args: Vec<Val>, sub: std::vec::Vec<Call>) -> Call {
    let args: std::vec::Vec<xdr::ScVal> = args.iter().map(|v| (&v).try_into_val(args.env()).unwrap()).collect();
    Call {
        function: xdr::SorobanAuthorizedFunction::ContractFn(xdr::InvokeContractArgs {
            contract_address: contract.into(),
            function_name: name.try_into().unwrap(),
            args: args.try_into().unwrap(),
        }),
        sub_invocations: sub.try_into().unwrap(),
    }
}
pub fn sign(env: &Env, who: &Address, nonce: i64, root: Call) -> xdr::SorobanAuthorizationEntry {
    let until = env.ledger().sequence() + 500;
    let payload = xdr::HashIdPreimage::SorobanAuthorization(xdr::HashIdPreimageSorobanAuthorization {
        network_id: xdr::Hash(env.ledger().network_id().to_array()),
        nonce,
        signature_expiration_ledger: until,
        invocation: root.clone(),
    });
    let digest = env.crypto().sha256(&Bytes::from_slice(env, &payload.to_xdr(Limits::none()).unwrap())).to_array();
    let signature = BytesN::from_array(env, &key(PersonClient::new(env, who).seed()).sign(&digest).to_bytes());
    let signature: Val = signature.into_val(env);
    xdr::SorobanAuthorizationEntry {
        root_invocation: root,
        credentials: xdr::SorobanCredentials::Address(xdr::SorobanAddressCredentials {
            address: who.into(),
            nonce,
            signature_expiration_ledger: until,
            signature: signature.try_into_val(env).unwrap(),
        }),
    }
}

// ---------- setup ----------
pub struct S<'a> {
    pub env: Env,
    pub a: pool::Client<'a>,
    pub b: pool::Client<'a>,
    pub usdc: TokenClient<'a>,
    pub xlm: TokenClient<'a>,
    pub vault: fee_vault::Client<'a>,
    pub way: WayOutClient<'a>,
    pub till: TillClient<'a>,
    /// 300 in pool A as collateral, 300 not as collateral, and 400 in a vault over pool A.
    pub maya: Address,
    pub ravi: Address,
    pub ana: Address,
    /// Owes 500 to pool A against 1,000 XLM and has no dollars.
    pub leo: Address,
    /// Has 1,000 dollars and nothing in any pool.
    pub nina: Address,
}

pub fn req(env: &Env, asset: &Address, amount: i128, request_type: u32) -> Vec<pool::Request> {
    vec![env, pool::Request { address: asset.clone(), amount, request_type }]
}

pub fn setup<'a>() -> S<'a> {
    let env = Env::default();
    env.mock_all_auths_allowing_non_root_auth();
    env.cost_estimate().budget().reset_unlimited();
    env.cost_estimate().disable_resource_limits();
    env.ledger().set_timestamp(1_700_000_000);
    env.ledger().set_sequence_number(1000);
    let who = || Address::generate(&env);
    let admin = who();
    let sac = || env.register_stellar_asset_contract_v2(admin.clone()).address();
    let (usdc, xlm, blnd) = (sac(), sac(), sac());
    let (oracle, backstop) = (env.register(Oracle, ()), env.register(Backstop, ()));
    let new_pool = || {
        let name = String::from_str(&env, "p");
        let args = (admin.clone(), name, oracle.clone(), 0_1000000u32, 6u32, 0i128, backstop.clone(), blnd.clone());
        let pool = pool::Client::new(&env, &env.register(pool::WASM, args));
        for asset in [&usdc, &xlm] {
            pool.queue_set_reserve(asset, &pool::ReserveConfig {
                index: 0, decimals: 7, c_factor: 0_9500000, l_factor: 0_9500000, util: 0_8000000, max_util: 0_9900000,
                r_base: 0_0100000, r_one: 0_0500000, r_two: 0_5000000, r_three: 1_5000000, reactivity: 20,
                supply_cap: 1_000_000 * U, enabled: true,
            });
            pool.set_reserve(asset);
        }
        pool.set_status(&3);
        pool.set_status(&0);
        pool
    };
    let (a, b) = (new_pool(), new_pool());
    let person = |seed: u32| env.register(Person, (seed,));
    let (maya, ravi, ana, leo, nina) = (person(1), person(2), person(3), person(4), person(5));
    let (whale, rich) = (who(), who());
    let mint = |asset: &Address, to: &Address, n: i128| StellarAssetClient::new(&env, asset).mint(to, &(n * U));
    for (to, n) in [(&maya, 300), (&ravi, 300), (&ana, 400), (&rich, 10_000), (&nina, 1_000)] {
        mint(&usdc, to, n);
    }
    mint(&xlm, &leo, 1_000);
    mint(&xlm, &whale, 5_000);
    let fee_args = (admin.clone(), a.address.clone(), usdc.clone(), 0u32, 0_1000000u32, None::<Address>);
    let vault = fee_vault::Client::new(&env, &env.register(fee_vault::WASM, fee_args));
    a.submit(&maya, &maya, &maya, &req(&env, &usdc, 300 * U, 2));
    a.submit(&ravi, &ravi, &ravi, &req(&env, &usdc, 300 * U, 0));
    vault.deposit(&ana, &(400 * U));
    b.submit(&rich, &rich, &rich, &req(&env, &usdc, 10_000 * U, 0));
    for (who, xlm_in, out) in [(&leo, 1_000, 500), (&whale, 5_000, 489)] {
        a.submit(who, who, who, &req(&env, &xlm, xlm_in * U, 2));
        a.submit(who, who, who, &req(&env, &usdc, out * U, 4));
    }
    let usdc = TokenClient::new(&env, &usdc);
    usdc.transfer(&leo, &rich, &(500 * U)); // spent
    let till = who();
    let way = WayOutClient::new(&env, &env.register(WayOut, (till.clone(),)));
    env.register_at(&till, Till, (way.address.clone(),));
    let (till, xlm) = (TillClient::new(&env, &till), TokenClient::new(&env, &xlm));
    env.mock_all_auths(); // from here every signature has to hang on the call its owner made
    env.ledger().set_sequence_number(1050); // the offers below are open
    S { env, a, b, usdc, xlm, vault, way, till, maya, ravi, ana, leo, nina }
}

impl S<'_> {
    pub fn offer(&self, seller: &Address, door: Door, amount: i128, id: u64) -> Offer {
        let asset = self.usdc.address.clone();
        Offer { seller: seller.clone(), door, asset, amount: amount * U, start: 1000, end: 1100, rise: 100, max_discount_bps: 200, id }
    }
    pub fn maya(&self, amount: i128, id: u64) -> Offer {
        self.offer(&self.maya, Door::Blend(self.a.address.clone(), true), amount, id)
    }
    pub fn ravi(&self, amount: i128, id: u64) -> Offer {
        self.offer(&self.ravi, Door::Blend(self.a.address.clone(), false), amount, id)
    }
    pub fn ana(&self, amount: i128, id: u64) -> Offer {
        self.offer(&self.ana, Door::FeeVault(self.vault.address.clone()), amount, id)
    }
    /// 200, 150 and 100 dollars leaving.
    pub fn three(&self) -> Vec<Offer> {
        vec![&self.env, self.maya(200, 1), self.ravi(150, 1), self.ana(100, 1)]
    }
    pub fn wait(&self, ledgers: u32) {
        self.env.ledger().with_mut(|l| l.sequence_number += ledgers);
    }
    /// Somebody marks the offers and half of the rise passes: 1% of discount.
    pub fn half_way(&self, offers: &Vec<Offer>) {
        self.way.mark(offers);
        self.wait(50);
    }
    pub fn owed(&self, pool: &pool::Client, who: &Address) -> i128 {
        let debt = pool.get_positions(who).liabilities.get(0).unwrap_or(0);
        debt * pool.get_reserve(&self.usdc.address).data.d_rate / 1_000_000_000_000
    }
    /// What pool A owes its savers, and what its borrowers owe it.
    pub fn books(&self) -> (i128, i128) {
        let d = self.a.get_reserve(&self.usdc.address).data;
        (d.b_supply * d.b_rate / 1_000_000_000_000, d.d_supply * d.d_rate / 1_000_000_000_000)
    }
    pub fn move_part(&self, repay: i128, xlm: i128) -> How {
        let (from, to, collateral) = (self.a.address.clone(), self.b.address.clone(), self.xlm.address.clone());
        How::Move(Move { from, to, repay, collateral, withdraw: xlm * U, deposit: xlm * U })
    }
    /// Leo's whole loan, from A to B.
    pub fn move_all(&self) -> How {
        self.move_part(self.owed(&self.a, &self.leo) + 10, 1_000)
    }

    /// What a saver signs, once, without knowing who will take it.
    pub fn signed_by_saver(&self, o: &Offer) -> Call {
        let (e, till, who) = (&self.env, &self.till.address, &o.seller);
        let calls = match &o.door {
            Door::Blend(pool, collateral) => {
                let ask = req(e, &o.asset, o.amount, if *collateral { 3 } else { 1 });
                std::vec![call(pool, "submit", (who, who, till, ask).into_val(e), std::vec![])]
            }
            Door::FeeVault(vault) => std::vec![
                call(vault, "withdraw", (who, o.amount).into_val(e), std::vec![]),
                call(&o.asset, "transfer", (who, till, o.amount).into_val(e), std::vec![]),
            ],
        };
        call(&self.way.address, "take", (o.clone(),).into_val(e), calls)
    }
    /// What the borrower signs to move the loan and take the offers.
    pub fn signed_by_mover(&self, offers: &Vec<Offer>, who: &Address, how: &How) -> Call {
        let (e, till) = (&self.env, &self.till.address);
        let How::Move(m) = how else { panic!() };
        let until = (e.ledger().sequence() / 1000 + 2) * 1000;
        let old = vec![
            e,
            pool::Request { address: self.usdc.address.clone(), amount: m.repay, request_type: 5 },
            pool::Request { address: m.collateral.clone(), amount: m.withdraw, request_type: 3 },
        ];
        let loan = pool::FlashLoan { amount: m.repay, asset: self.usdc.address.clone(), contract: till.clone() };
        call(&self.way.address, "take", (offers.clone(), who, how.clone(), 0i128).into_val(e), std::vec![
            call(&m.collateral, "approve", (who, &m.to, m.deposit, until).into_val(e), std::vec![]),
            call(&m.to, "flash_loan", (who, loan, req(e, &m.collateral, m.deposit, 2)).into_val(e), std::vec![
                call(&m.from, "submit", (who, till, who, old).into_val(e), std::vec![]),
            ]),
        ])
    }
    /// Nothing is mocked any more: exactly these signatures and no others.
    pub fn sign_all(&self, offers: &Vec<Offer>, how: &How) {
        let mut signed = std::vec![sign(&self.env, &self.leo, 1, self.signed_by_mover(offers, &self.leo, how))];
        for (i, o) in offers.iter().enumerate() {
            signed.push(sign(&self.env, &o.seller, 100 + i as i64, self.signed_by_saver(&o)));
        }
        self.env.set_auths(&signed);
    }
}
