//! The adapter must pass on Reflector's price and time as they are, only rescaled, and never invent a price.
use reflector_adapter::{Asset, PriceData, ReflectorAdapter, ReflectorAdapterClient};
use soroban_sdk::{contract, contractimpl, symbol_short, testutils::Address as _, Address, Env, Symbol};

#[contract]
struct Feed;
#[contractimpl]
impl Feed {
    pub fn set(e: Env, symbol: Symbol, price: i128, timestamp: u64, decimals: u32) {
        e.storage().instance().set(&symbol, &PriceData { price, timestamp });
        e.storage().instance().set(&symbol_short!("dec"), &decimals);
    }
    pub fn lastprice(e: Env, asset: Asset) -> Option<PriceData> {
        match asset {
            Asset::Other(s) => e.storage().instance().get(&s),
            Asset::Stellar(_) => None,
        }
    }
    pub fn decimals(e: Env) -> u32 {
        e.storage().instance().get(&symbol_short!("dec")).unwrap()
    }
}

struct T {
    e: Env,
    adapter: ReflectorAdapterClient<'static>,
    feed: FeedClient<'static>,
    xlm: Address,
}
fn setup() -> T {
    let e = Env::default();
    e.mock_all_auths();
    let feed = e.register(Feed, ());
    let adapter = e.register(ReflectorAdapter, (Address::generate(&e), feed.clone()));
    let t = T { adapter: ReflectorAdapterClient::new(&e, &adapter), feed: FeedClient::new(&e, &feed), xlm: Address::generate(&e), e };
    t.adapter.set_symbol(&t.xlm, &symbol_short!("XLM"));
    t
}

#[test]
fn rescales_the_price_to_7_decimals_and_keeps_its_time() {
    let t = setup();
    assert_eq!(t.adapter.decimals(), 7);
    for (raw, dec) in [(21_345_678_900_000i128, 14u32), (2_134_567, 7), (2_134, 4)] {
        t.feed.set(&symbol_short!("XLM"), &raw, &1_700_000_123, &dec);
        let want = if dec == 4 { 2_134_000 } else { 2_134_567 };
        assert_eq!(t.adapter.lastprice(&Asset::Stellar(t.xlm.clone())), Some(PriceData { price: want, timestamp: 1_700_000_123 }));
    }
}

#[test]
fn an_unknown_token_or_an_empty_feed_has_no_price() {
    let t = setup();
    t.feed.set(&symbol_short!("USDC"), &1, &1, &7);
    assert_eq!(t.adapter.lastprice(&Asset::Stellar(Address::generate(&t.e))), None); // never mapped
    assert_eq!(t.adapter.lastprice(&Asset::Stellar(t.xlm.clone())), None); // mapped, but the feed has nothing
}

#[test]
fn only_the_admin_can_choose_which_feed_prices_a_token() {
    let t = setup();
    t.e.set_auths(&[]);
    assert!(t.adapter.try_set_symbol(&t.xlm, &symbol_short!("USDC")).is_err());
    t.feed.mock_all_auths().set(&symbol_short!("XLM"), &2_134_567, &5, &7);
    assert_eq!(t.adapter.lastprice(&Asset::Stellar(t.xlm.clone())).unwrap().price, 2_134_567);
}
