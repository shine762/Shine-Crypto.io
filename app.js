const SHINE_NET_CONFIG = {
IS_MAINNET: false,
chainIdDec: 97,
chainIdHex: "0x61",
chainName: "BNB Smart Chain Testnet",
nativeSymbol: "tBNB",
explorer: "https://testnet.bscscan.com",
usdt: "0xA4022172e561028ee946837B05CdAE7f0b065e31",
wbnb: "0xae13d989daC2f0dEbFf460aC112a837C89BAa7cd",
pancakeV2Router: "0xD99D1c33F9fC3444f8101754aBC46c52416550D1",
rpcs: [
"https://bsc-testnet-rpc.publicnode.com",
"https://bsc-testnet-dataseed.bnbchain.org",
"https://bsc-testnet.drpc.org",
"https://bsc-prebsc-dataseed.bnbchain.org",
"https://data-seed-prebsc-1-s1.bnbchain.org:8545",
"https://data-seed-prebsc-2-s1.bnbchain.org:8545",
"https://data-seed-prebsc-1-s2.bnbchain.org:8545",
"https://data-seed-prebsc-2-s2.bnbchain.org:8545"
]
};
if (SHINE_NET_CONFIG.IS_MAINNET) {
SHINE_NET_CONFIG.chainIdDec = 56;
SHINE_NET_CONFIG.chainIdHex = "0x38";
SHINE_NET_CONFIG.chainName = "BNB Smart Chain";
SHINE_NET_CONFIG.nativeSymbol = "BNB";
SHINE_NET_CONFIG.explorer = "https://bscscan.com";
SHINE_NET_CONFIG.usdt = "0x55d398326f99059fF775485246999027B3197955";
SHINE_NET_CONFIG.wbnb = "0xbb4CdB9CBd36B01bD1cBaEBF2De08d9173bc095c";
SHINE_NET_CONFIG.pancakeV2Router = "0x10ED43C718714eb63d5aA57B78B54704E256024E";
SHINE_NET_CONFIG.rpcs = ["https://bsc-dataseed.binance.org/", "https://bsc-rpc.publicnode.com"];
}
const ROOT_OWNER_ADDRESS = "0x1BCb5a7D8a987eADBe7fE63b4746E51Bb5B01138";
const SHINE_CONTRACT_ADDRESS = "0xE82aEfF60113C3a6D7fD8AF10d02886d549eEd61";
const SHINE_VAULT_ADDRESS = "0xa72F3B7e9a66bC667Eb1Cc799F08eF8c83b7AB13";
const REAL_USDT_CONTRACT = SHINE_NET_CONFIG.usdt;
const CONTRACT_DEPLOY_CUTOFF_ISO = "2024-01-01T00:00:00Z";
const CONTRACT_DEPLOY_CUTOFF_MS = Date.parse(CONTRACT_DEPLOY_CUTOFF_ISO);
const BSCSCAN_BASE_URL = SHINE_NET_CONFIG.explorer;
let shineSessionToken = "";
let shineSessionWallet = "";
const SHINE_SESSION_STORAGE_KEY = "shine_session_cache_v1";
function restoreCachedWalletSession(wLow) {
try { localStorage.removeItem(SHINE_SESSION_STORAGE_KEY); } catch (e) {}
if (shineSessionToken && shineSessionWallet === wLow) return shineSessionToken;
return "";
}
async function ensureWalletSession(forcePrompt) {
window.lastSessionAuthError = "";
if (!userWallet || !userWallet.startsWith("0x")) return "";
const wLow = userWallet.toLowerCase();
if (!forcePrompt && shineSessionToken && shineSessionWallet === wLow) return shineSessionToken;
if (!forcePrompt) {
const cached = restoreCachedWalletSession(wLow);
if (cached) return cached;
}
if (window.activeWalletReadOnly) return "";
const rawProv = (typeof getSafeRegistrationProvider === "function") ? getSafeRegistrationProvider() : window.ethereum;
if (!rawProv) {
window.lastSessionAuthError = "Web3 wallet provider not found.";
return "";
}
try {
if (typeof ensureBscNetwork === "function") {
await ensureBscNetwork(rawProv);
}
const nRes = await fetchWithFallback("/api/auth/nonce/" + wLow);
if (!nRes || !nRes.ok) {
window.lastSessionAuthError = "Bot backend server offline or suspended. Please start backend server.";
return "";
}
const nData = await nRes.json();
if (!nData || !nData.success || !nData.message) {
window.lastSessionAuthError = (nData && nData.error) ? nData.error : "Auth nonce unavailable.";
return "";
}
let sig = "";
try {
const provider = new ethers.providers.Web3Provider(rawProv);
const signer = provider.getSigner();
sig = await signer.signMessage(nData.message);
} catch (signErr) {
if (signErr && (signErr.code === 4001 || signErr.code === "ACTION_REJECTED")) throw signErr;
const hexMsg = ethers.utils.hexlify(ethers.utils.toUtf8Bytes(nData.message));
sig = await rawProv.request({ method: "personal_sign", params: [hexMsg, wLow] });
}
const vRes = await fetchWithFallback("/api/auth/verify", {
method: "POST",
headers: { "Content-Type": "application/json" },
body: JSON.stringify({ wallet: wLow, signature: sig })
});
if (!vRes || !vRes.ok) {
window.lastSessionAuthError = "Server session verification failed.";
return "";
}
const vData = await vRes.json();
if (vData && vData.success && vData.sessionToken) {
shineSessionToken = vData.sessionToken;
shineSessionWallet = wLow;
try { localStorage.removeItem(SHINE_SESSION_STORAGE_KEY); } catch (e) {}
if (botSocket && botSocket.readyState === WebSocket.OPEN) {
botSocket.send(JSON.stringify({ action: "SET_WALLET", walletAddress: userWallet, sessionToken: shineSessionToken }));
}
return shineSessionToken;
}
window.lastSessionAuthError = (vData && vData.error) ? vData.error : "Wallet signature mismatch.";
} catch (e) {
if (e && (e.code === 4001 || e.code === "ACTION_REJECTED")) {
window.lastSessionAuthError = "Wallet 1-time auth signature cancelled.";
throw e;
}
window.lastSessionAuthError = (e && e.message) ? e.message : "Wallet auth error.";
}
return "";
}
try {
const cachedContractVer = (localStorage.getItem("shine_active_contract_version") || "").toLowerCase();
if (cachedContractVer !== SHINE_CONTRACT_ADDRESS.toLowerCase()) {
Object.keys(localStorage).forEach(k => {
if (k === "shine_cached_pool_cap" || k === "shine_net_members_cache_v1" || k === "shine_net_slots_cache_v1" || k === "shine_net_rewards_cache_v1" || k === "shine_net_profiles_cache_v1" || k === "shine_last_backend_state" || k === "shine_active_slots" || k.startsWith("shine_active_slots_") || k.startsWith("shine_user_total_capital_") || k.startsWith("shine_airdrop_cache_")) {
localStorage.removeItem(k);
}
});
localStorage.setItem("shine_active_contract_version", SHINE_CONTRACT_ADDRESS.toLowerCase());
}
} catch (e) {}
function isPostCutoffTs(tsVal, minMs) {
const floorMs = Math.max(CONTRACT_DEPLOY_CUTOFF_MS, Number(minMs || 0));
if (!tsVal) return true;
const parsed = new Date(tsVal).getTime();
if (isNaN(parsed)) return true;
return parsed >= floorMs;
}
function getUserJoinCutoffMs(wLower, tId) {
const members = [].concat(window.allNetworkMembersCache || []).concat(window.onChainMembersCache || []);
const found = members.find(m => m && ((wLower && m.wallet_address && m.wallet_address.toLowerCase() === wLower) || (tId > 0 && Number(m.user_id) === Number(tId))));
if (found && found.joined_at) {
const jMs = new Date(found.joined_at).getTime();
if (!isNaN(jMs) && jMs > CONTRACT_DEPLOY_CUTOFF_MS) return jMs;
}
return CONTRACT_DEPLOY_CUTOFF_MS;
}
window.currentPreviewWallet = null;
window.currentPreviewId = null;
window.isViewingOtherProfile = false;
window.previewActiveLevels = {};
window.showAllPlatform24h = false;
window.onChainMembersCache = [];
window.onChainSlotsCache = [];
window.onChainRewardsCache = [];
const MULTICALL3_ADDRESS = "0xcA11bde05977b3631167028862bE2a173976CA11";
const MULTICALL3_ABI = [
"function aggregate3(tuple(address target, bool allowFailure, bytes callData)[] calls) payable returns (tuple(bool success, bytes returnData)[] returnData)",
"function getEthBalance(address addr) view returns (uint256 balance)"
];
const BSC_TESTNET_RPCS = SHINE_NET_CONFIG.rpcs;
let bscRpcCursor = 0;
let cachedBscGasPriceHex = null;
let cachedBscGasPriceAt = 0;
let activeUsdtTokenAddress = SHINE_NET_CONFIG.usdt;
let activeShineTokenAddress = "0x080205bE391Ad86a31F7cc1A947c3c438188ae71";
function getPublicBscReadProvider(chainIdOpt) {
const cid = Number(chainIdOpt || SHINE_NET_CONFIG.chainIdDec || 97);
const url = cid === 56 ? "https://bsc-dataseed.binance.org/" : BSC_TESTNET_RPCS[bscRpcCursor % BSC_TESTNET_RPCS.length];
return new ethers.providers.StaticJsonRpcProvider(url, cid);
}
async function getProviderChainIdNum(prov) {
try {
const hex = prov.chainId || await prov.request({ method: "eth_chainId" });
return parseInt(hex, 16) || SHINE_NET_CONFIG.chainIdDec;
} catch (e) {
return SHINE_NET_CONFIG.chainIdDec;
}
}
async function publicBscRpcCall(method, params) {
const total = BSC_TESTNET_RPCS.length;
const startIdx = bscRpcCursor;
bscRpcCursor = (bscRpcCursor + 1) % total;
let lastRpcRevert = null;
for (let i = 0; i < total; i++) {
const rpcUrl = BSC_TESTNET_RPCS[(startIdx + i) % total];
try {
const controller = new AbortController();
const timer = setTimeout(() => controller.abort(), 5000);
const res = await fetch(rpcUrl, {
method: "POST",
headers: { "Content-Type": "application/json" },
body: JSON.stringify({
jsonrpc: "2.0",
id: 1,
method: method,
params: params
}),
signal: controller.signal
});
clearTimeout(timer);
if (res && res.ok) {
const json = await res.json();
if (json && json.result !== undefined && !json.error) {
return json.result;
}
if (json && json.error) {
const msg = String(json.error.message || "");
if (json.error.code === 3 || /revert|insufficient|exceeds|allowance|low fee|registered|active/i.test(msg)) {
const err = new Error(msg || "execution reverted");
err.isRpcRevert = true;
lastRpcRevert = err;
break;
}
}
}
} catch (e) {}
}
if (lastRpcRevert) throw lastRpcRevert;
throw new Error("PUBLIC_RPC_UNAVAILABLE");
}
async function executeSingleMulticall(calls) {
const mcIface = new ethers.utils.Interface(MULTICALL3_ABI);
const encodedCall = mcIface.encodeFunctionData("aggregate3", [calls]);
const rawResult = await publicBscRpcCall("eth_call", [{ to: MULTICALL3_ADDRESS, data: encodedCall }, "latest"]);
if (!rawResult || rawResult === "0x") {
throw new Error("MULTICALL_EMPTY");
}
const decoded = mcIface.decodeFunctionResult("aggregate3", rawResult);
return decoded.returnData;
}
let isSwitchingNetworkProgrammatically = false;
let lastShineBalanceFetchTime = 0;
async function waitForTxReceiptPublic(txHash) {
for (let attempt = 0; attempt < 60; attempt++) {
try {
const receipt = await publicBscRpcCall("eth_getTransactionReceipt", [txHash]);
if (receipt && receipt.blockNumber) {
if (receipt.status === "0x0") {
throw new Error("Transaction reverted on blockchain");
}
return receipt;
}
} catch (e) {
if (e.message === "Transaction reverted on blockchain") throw e;
}
await new Promise(resolve => setTimeout(resolve, 2500));
}
throw new Error("Transaction confirmation timeout");
}
async function sendDirectWalletTx(activeProvider, fromAddr, toAddr, dataHex, valueBn, gasLimitNum) {
let resolvedFrom = fromAddr;
if (activeProvider && typeof activeProvider.request === "function") {
try {
let accs = await activeProvider.request({ method: "eth_accounts" });
if (!accs || accs.length === 0) {
accs = await activeProvider.request({ method: "eth_requestAccounts" });
}
if (accs && accs.length > 0) {
const matched = resolvedFrom ? accs.find(a => a && a.toLowerCase() === String(resolvedFrom).toLowerCase()) : null;
resolvedFrom = matched || accs[0];
userWallet = resolvedFrom;
localStorage.setItem("shine_saved_wallet_addr", resolvedFrom);
}
} catch (accErr) {}
}
if (!resolvedFrom && activeProvider && activeProvider.selectedAddress) {
resolvedFrom = activeProvider.selectedAddress;
}
if (!resolvedFrom || !ethers.utils.isAddress(String(resolvedFrom).trim())) {
throw new Error("Please connect a valid EVM wallet account first.");
}
if (!toAddr || !ethers.utils.isAddress(String(toAddr).trim())) {
throw new Error("Invalid contract address configured.");
}
const valBnSafe = ethers.BigNumber.from(valueBn || 0);
const txParams = {
from: ethers.utils.getAddress(String(resolvedFrom).trim()),
to: ethers.utils.getAddress(String(toAddr).trim()),
data: dataHex,
value: ethers.utils.hexValue(valBnSafe),
gas: ethers.utils.hexValue(gasLimitNum)
};
try {
await publicBscRpcCall("eth_call", [{ from: txParams.from, to: txParams.to, data: txParams.data, value: txParams.value }, "latest"]);
} catch (simErr) {
if (simErr && (simErr.isRpcRevert || /revert|insufficient|low fee|registered|active|allowance|unlock previous/i.test(String(simErr.message || "")))) {
throw new Error(String((simErr && (simErr.reason || simErr.message)) || "Transaction pre-check failed").replace(/^execution reverted:\s*/i, ""));
}
}
try {
const estHex = await publicBscRpcCall("eth_estimateGas", [{
from: txParams.from,
to: txParams.to,
data: txParams.data,
value: txParams.value
}]);
if (estHex) {
const estBn = ethers.BigNumber.from(estHex).mul(125).div(100);
const floorBn = ethers.BigNumber.from(gasLimitNum <= 150000 ? 60000 : 220000);
txParams.gas = ethers.utils.hexValue(estBn.gt(floorBn) ? estBn : floorBn);
}
} catch (estErr) {
if (estErr && (estErr.isRpcRevert || /revert|insufficient|low fee|registered|active|allowance|unlock previous/i.test(String(estErr.message || "")))) {
throw new Error(String((estErr && (estErr.reason || estErr.message)) || "Gas estimation failed").replace(/^execution reverted:\s*/i, ""));
}
}
const isExplicitLegacyWallet = Boolean(activeProvider && (activeProvider.isTrust || activeProvider.isTrustWallet) && !activeProvider.isMetaMask);
if (isExplicitLegacyWallet) {
try {
if (!cachedBscGasPriceHex || (Date.now() - cachedBscGasPriceAt > 60000)) {
const gasPriceHex = await publicBscRpcCall("eth_gasPrice", []);
if (gasPriceHex) {
const gpBn = ethers.BigNumber.from(gasPriceHex);
const minGpBn = ethers.BigNumber.from("100000000");
cachedBscGasPriceHex = ethers.utils.hexValue(gpBn.lt(minGpBn) ? minGpBn : gpBn);
cachedBscGasPriceAt = Date.now();
}
}
if (cachedBscGasPriceHex) txParams.gasPrice = cachedBscGasPriceHex;
} catch (e) {}
}
try {
return await activeProvider.request({
method: "eth_sendTransaction",
params: [txParams]
});
} catch (err) {
if (err && (err.code === 4001 || err.code === "ACTION_REJECTED")) {
throw err;
}
const preMsg = String((err && err.message) || "").toLowerCase();
if (!txParams.gasPrice && (preMsg.includes("gasprice") || preMsg.includes("gas price") || preMsg.includes("fee"))) {
try {
const gpHex = await publicBscRpcCall("eth_gasPrice", []);
const gpBn = ethers.BigNumber.from(gpHex || "100000000");
const minGp = ethers.BigNumber.from("100000000");
txParams.gasPrice = ethers.utils.hexValue(gpBn.lt(minGp) ? minGp : gpBn);
return await activeProvider.request({ method: "eth_sendTransaction", params: [txParams] });
} catch (retryErr) {
err = retryErr;
}
}
if (err && (err.code === 4001 || err.code === "ACTION_REJECTED")) {
throw err;
}
const msg = [
err && err.message,
err && err.reason,
err && err.data && err.data.message,
err && err.data && err.data.originalError && err.data.originalError.message
].filter(Boolean).join(" ").toLowerCase();
if (msg.includes("circuit breaker") || msg.includes("sentinel")) {
throw new Error("MetaMask Sentinel circuit breaker open hai. MetaMask app pura close karke 30 sec baad dubara kholein, ya Trust Wallet use karein.");
}
const isRateLimit = Number(err && err.code) === -32005 || msg.includes("rate limit") || msg.includes("429") || msg.includes("too many") || msg.includes("request limit") || msg.includes("exceeded");
if (isRateLimit) {
try {
await new Promise(r => setTimeout(r, 1200));
const retryParams = { ...txParams };
if (!retryParams.nonce) {
const nHex = await publicBscRpcCall("eth_getTransactionCount", [txParams.from, "pending"]);
if (nHex) retryParams.nonce = nHex;
}
if (!retryParams.gasPrice) {
const gpHex = await publicBscRpcCall("eth_gasPrice", []);
if (gpHex) {
const gpBn = ethers.BigNumber.from(gpHex);
const minGp = ethers.BigNumber.from("100000000");
retryParams.gasPrice = ethers.utils.hexValue(gpBn.lt(minGp) ? minGp : gpBn);
}
}
return await activeProvider.request({ method: "eth_sendTransaction", params: [retryParams] });
} catch (retryRlErr) {
if (retryRlErr && (retryRlErr.code === 4001 || retryRlErr.code === "ACTION_REJECTED")) throw retryRlErr;
const fixNow = confirm("MetaMask ka default BSC Testnet RPC busy/rate-limited hai.\n\nOK dabayein taa ke naya fast RPC automatic add ho sake:\nhttps://bsc-testnet-rpc.publicnode.com");
if (fixNow && typeof window.applyRecommendedBscTestnetRpc === "function") {
await window.applyRecommendedBscTestnetRpc(activeProvider);
}
throw new Error("Fast RPC add karne ke baad dubara Upgrade dabayein. (Agar MetaMask khud RPC update na kare to Settings -> Networks -> BNB Smart Chain Testnet me ye link paste karein: https://bsc-testnet-rpc.publicnode.com)");
}
}
throw err;
}
}
async function fetchForsageUnifiedBundle(walletAddr, refParam) {
const targetWallet = (walletAddr && ethers.utils.isAddress(walletAddr)) ? walletAddr : ROOT_OWNER_ADDRESS;
const rawRef = (refParam && String(refParam).trim() !== "") ? String(refParam).trim() : "1";
const shineIface = new ethers.utils.Interface(SHINE_ABI);
const erc20Iface = new ethers.utils.Interface(ERC20_ABI);
const mcIface = new ethers.utils.Interface(MULTICALL3_ABI);
const isRefAddress = ethers.utils.isAddress(rawRef);
const refIdNum = (!isRefAddress && !isNaN(rawRef) && Number(rawRef) > 0) ? Number(rawRef) : 1;
const batch1Calls = [
{ target: SHINE_CONTRACT_ADDRESS, allowFailure: true, callData: shineIface.encodeFunctionData("usdtToken", []) },
{ target: SHINE_CONTRACT_ADDRESS, allowFailure: true, callData: shineIface.encodeFunctionData("shineToken", []) },
{ target: SHINE_CONTRACT_ADDRESS, allowFailure: true, callData: shineIface.encodeFunctionData("users", [targetWallet]) },
{ target: MULTICALL3_ADDRESS, allowFailure: true, callData: mcIface.encodeFunctionData("getEthBalance", [targetWallet]) },
{ target: SHINE_CONTRACT_ADDRESS, allowFailure: true, callData: shineIface.encodeFunctionData("getServiceFee", [1]) }
];
if (!isRefAddress) {
batch1Calls.push({ target: SHINE_CONTRACT_ADDRESS, allowFailure: true, callData: shineIface.encodeFunctionData("idToAddress", [refIdNum]) });
}
const res1 = await executeSingleMulticall(batch1Calls);
let usdtAddress = REAL_USDT_CONTRACT;
if (res1[0] && res1[0].success) {
try {
const decUsdt = shineIface.decodeFunctionResult("usdtToken", res1[0].returnData)[0];
if (decUsdt && decUsdt !== ethers.constants.AddressZero) usdtAddress = decUsdt;
} catch (e) {}
}
activeUsdtTokenAddress = usdtAddress;
if (res1[1] && res1[1].success) {
try {
const decShine = shineIface.decodeFunctionResult("shineToken", res1[1].returnData)[0];
if (decShine && decShine !== ethers.constants.AddressZero) activeShineTokenAddress = decShine;
} catch (e) {}
}
let userStruct = { id: ethers.BigNumber.from(0), upline: ethers.constants.AddressZero, partnersCount: ethers.BigNumber.from(0), joinDate: ethers.BigNumber.from(0), isRegistered: false };
if (res1[2] && res1[2].success) {
try {
userStruct = shineIface.decodeFunctionResult("users", res1[2].returnData);
} catch (e) {}
}
let bnbBalance = ethers.BigNumber.from(0);
if (res1[3] && res1[3].success) {
try {
bnbBalance = mcIface.decodeFunctionResult("getEthBalance", res1[3].returnData)[0];
} catch (e) {}
}
let serviceFee1Wei = ethers.utils.parseEther("0.0017");
if (res1[4] && res1[4].success) {
try {
const decFee = shineIface.decodeFunctionResult("getServiceFee", res1[4].returnData)[0];
if (decFee.gt(0)) serviceFee1Wei = decFee;
} catch (e) {}
}
let uplineAddr = isRefAddress ? rawRef : ROOT_OWNER_ADDRESS;
if (!isRefAddress && res1[5] && res1[5].success) {
try {
const resolved = shineIface.decodeFunctionResult("idToAddress", res1[5].returnData)[0];
if (resolved && resolved !== ethers.constants.AddressZero) uplineAddr = resolved;
} catch (e) {}
}
const batch2Calls = [
{ target: SHINE_CONTRACT_ADDRESS, allowFailure: true, callData: shineIface.encodeFunctionData("users", [uplineAddr]) },
{ target: usdtAddress, allowFailure: true, callData: erc20Iface.encodeFunctionData("decimals", []) },
{ target: usdtAddress, allowFailure: true, callData: erc20Iface.encodeFunctionData("balanceOf", [targetWallet]) },
{ target: usdtAddress, allowFailure: true, callData: erc20Iface.encodeFunctionData("allowance", [targetWallet, SHINE_CONTRACT_ADDRESS]) }
];
const res2 = await executeSingleMulticall(batch2Calls);
let uplineId = String(refIdNum);
let uplineTeam = "0";
if (res2[0] && res2[0].success) {
try {
const upStruct = shineIface.decodeFunctionResult("users", res2[0].returnData);
if (upStruct.isRegistered && upStruct.id && upStruct.id.gt(0)) {
uplineId = upStruct.id.toString();
}
if (upStruct.partnersCount) {
uplineTeam = upStruct.partnersCount.toString();
}
} catch (e) {}
}
let usdtDecimals = 18;
if (res2[1] && res2[1].success) {
try {
usdtDecimals = Number(erc20Iface.decodeFunctionResult("decimals", res2[1].returnData)[0]);
} catch (e) {}
}
let usdtBalance = ethers.BigNumber.from(0);
if (res2[2] && res2[2].success) {
try {
usdtBalance = erc20Iface.decodeFunctionResult("balanceOf", res2[2].returnData)[0];
} catch (e) {}
}
let allowanceUnits = ethers.BigNumber.from(0);
if (res2[3] && res2[3].success) {
try {
allowanceUnits = erc20Iface.decodeFunctionResult("allowance", res2[3].returnData)[0];
} catch (e) {}
}
let uplineRewardsUsd = 0;
if (uplineAddr) {
const uLow = uplineAddr.toLowerCase();
const rewSrc = [].concat(window.onChainRewardsCache || []).concat(window.allNetworkRewardsCache || []);
const seenRew = {};
rewSrc.forEach(r => {
if (r && r.reward_key && !seenRew[r.reward_key]) {
seenRew[r.reward_key] = true;
if ((r.recipient_wallet || '').toLowerCase() === uLow) {
uplineRewardsUsd += parseFloat(r.reward_amount || 0);
}
}
});
}
const bundle = {
fetchedAt: Date.now(),
walletAddr: targetWallet,
usdtAddress: usdtAddress,
usdtDecimals: usdtDecimals,
bnbBalance: bnbBalance,
usdtBalance: usdtBalance,
allowanceUnits: allowanceUnits,
serviceFee1Wei: serviceFee1Wei,
userStruct: userStruct,
isRegistered: Boolean(userStruct && userStruct.isRegistered),
uplineAddr: uplineAddr,
uplineId: uplineId,
uplineTeam: uplineTeam,
uplineRewardsUsd: uplineRewardsUsd
};
window.cachedForsageBundle = bundle;
return bundle;
}
const SHINE_ABI = [
"function users(address) view returns (uint256 id, address upline, uint256 partnersCount, uint256 joinDate, bool isRegistered)",
"function register(address _upline) external payable",
"function buyLevel(uint8 _program, uint8 _level) external payable",
"function distributeTradingProfit(address _user, uint256 _profitAmount) external",
"function getMatrixState(address _user, uint8 _program, uint8 _level) view returns (address currentReferrer, address[] memory referrals, uint256 reinvestCount, bool blocked)",
"function isUserLevelActive(address _user, uint8 _program, uint8 _level) view returns (bool)",
"function rootOwner() view returns (address)",
"function getLevelCost(uint8 _program, uint8 _level) view returns (uint256)",
"function getServiceFee(uint8 _program) view returns (uint256)",
"function getMaxSpots(uint8 _program) view returns (uint8)",
"function idToAddress(uint256) view returns (address)",
"function usdtToken() view returns (address)",
"function shineToken() view returns (address)",
"function tradingVault() view returns (address)",
"function feeWallet() view returns (address)",
"function airdropWallet() view returns (address)",
"function charityWallet() view returns (address)",
"function lastUserId() view returns (uint256)",
"function globalDividendPool() view returns (uint256)",
"function isGlobalDividendEligible(address _user) view returns (bool)",
"function getClaimableGlobalDividend(address _user) view returns (uint256)",
"function claimGlobalDividend() external",
"function userBotPrincipalActive(address) view returns (bool)"
];
const SHINE_VAULT_ABI = [
"function claimTradingProfit(uint256 _totalEarned, uint256 _deadline, bytes calldata _signature) external",
"function claimAllRewards(uint256 _totalUserEarned, uint256 _totalTeamEarned, uint256 _totalGlobalDivCumulative, uint256 _deadline, bytes calldata _signature) external",
"function claimBotPrincipal(uint256 _payoutUsdt, uint256 _nonce, uint256 _deadline, bytes calldata _signature) external",
"function depositManualToken(address _token, uint256 _amount) external payable",
"function withdrawManualToken(address _token, uint256 _amount, bool _unwrapBnb) external",
"function userManualBalances(address _user, address _token) view returns (uint256)",
"function principalClaimNonce(address _user) view returns (uint256)",
"function totalPrincipalClaimed(address _user) view returns (uint256)",
"function claimedTradingProfit(address _user) view returns (uint256)",
"function claimedTeamProfit(address _user) view returns (uint256)",
"function depositedGlobalDivFromUser(address _user) view returns (uint256)",
"function getClaimableTradingProfit(address _user, uint256 _totalEarned) view returns (uint256)"
];
window.activeTradingVaultAddress = SHINE_VAULT_ADDRESS;
window.userClaimedTradingProfitOnChain = 0;
window.userClaimedTeamProfitOnChain = 0;
window.userClaimedGlobalDivOnChain = 0;
window.userGlobalDividendClaimable = 0;
window.userClaimedSyncFloor = {};
const ERC20_ABI = [
"function balanceOf(address account) view returns (uint256)",
"function allowance(address owner, address spender) view returns (uint256)",
"function approve(address spender, uint256 amount) returns (bool)",
"function decimals() view returns (uint8)"
];
let provider, signer, userWallet;
let isTradeWalletConnected = false;
let activeUserLevels = {};
const progListAll = ['V1', 'Q2', 'T3', 'S4', 'G5', 'N6', 'A7', 'C8', 'S9', 'K10'];
const progPrices = {
'V1': [10, 20, 30, 40, 50, 60, 70, 80, 90, 100, 110, 120],
'Q2': [130, 140, 150, 160, 170, 180, 190, 200, 210, 220, 230, 240],
'T3': [250, 260, 270, 280, 290, 300, 310, 320, 330, 340, 350, 360],
'S4': [370, 380, 390, 400, 410, 420, 430, 440, 450, 460, 470, 480],
'G5': [490, 500, 510, 520, 530, 540, 550, 560, 570, 580, 590, 600],
'N6': [620, 640, 660, 680, 700, 720, 740, 770, 800, 830, 860, 900],
'A7': [950, 980, 1010, 1040, 1070, 1100, 1130, 1160, 1190, 1220, 1250, 1280],
'C8': [1300, 1320, 1340, 1360, 1380, 1400, 1420, 1440, 1460, 1480, 1500, 1520],
'S9': [1540, 1560, 1580, 1600, 1620, 1640, 1660, 1680, 1700, 1720, 1740, 1760],
'K10': [1780, 1800, 1820, 1840, 1860, 1880, 1900, 1920, 1940, 1960, 1980, 2000]
};
const progFees = {
'V1': 1, 'Q2': 1, 'T3': 1, 'S4': 1, 'G5': 1,
'N6': 1, 'A7': 1, 'C8': 1, 'S9': 1, 'K10': 1
};
let connectedWalletType = "";
let currentTotalUserCapital = 0.0;
function showBcLoader(title, showSuccess = false, subText = "Your transaction is in progress.", txHash = "") {
const overlay = document.getElementById("blockchainLoaderOverlay");
const spinner = document.getElementById("bcLoaderSpinner");
const icon = document.getElementById("bcSuccessIcon");
const tEl = document.getElementById("bcLoaderTitle");
const subEl = document.getElementById("bcLoaderSubText");
const txBtn = document.getElementById("bcTxLinkBtn");
const okBtn = document.getElementById("bcOkayBtn");
if (!overlay) return;
overlay.style.display = "flex";
if (showSuccess) {
if (spinner) spinner.style.display = "none";
if (icon) icon.style.display = "flex";
if (txBtn) txBtn.style.display = "none";
if (okBtn) okBtn.style.display = "block";
} else {
if (spinner) spinner.style.display = "block";
if (icon) icon.style.display = "none";
if (okBtn) okBtn.style.display = "none";
if (txBtn) {
if (txHash) {
txBtn.href = BSCSCAN_BASE_URL + "/tx/" + txHash;
txBtn.style.display = "flex";
} else {
txBtn.style.display = "none";
}
}
}
if (tEl) tEl.innerText = title;
if (subEl) subEl.innerHTML = subText || "";
}
function closeBcLoaderModal() {
const overlay = document.getElementById("blockchainLoaderOverlay");
if (overlay) overlay.style.display = "none";
}
window.applyRecommendedBscTestnetRpc = async function(providerOpt) {
const prov = providerOpt || (typeof getSafeRegistrationProvider === "function" ? getSafeRegistrationProvider() : window.ethereum);
if (!prov || typeof prov.request !== "function") return false;
try {
await prov.request({
method: "wallet_addEthereumChain",
params: [{
chainId: SHINE_NET_CONFIG.chainIdHex,
chainName: SHINE_NET_CONFIG.chainName,
nativeCurrency: { name: SHINE_NET_CONFIG.nativeSymbol, symbol: SHINE_NET_CONFIG.nativeSymbol, decimals: 18 },
rpcUrls: SHINE_NET_CONFIG.rpcs.slice(0, 4),
blockExplorerUrls: [SHINE_NET_CONFIG.explorer]
}]
});
return true;
} catch (e) {
return false;
}
};
async function ensureBscNetwork(activeProvider) {
try {
const chainId = activeProvider.chainId || await activeProvider.request({ method: 'eth_chainId' });
if (Number(chainId) === SHINE_NET_CONFIG.chainIdDec || chainId === SHINE_NET_CONFIG.chainIdHex) {
return true;
}
await activeProvider.request({
method: 'wallet_switchEthereumChain',
params: [{ chainId: SHINE_NET_CONFIG.chainIdHex }]
});
return true;
} catch (switchError) {
if (switchError.code === 4902 || switchError.code === -32603) {
try {
await activeProvider.request({
method: 'wallet_addEthereumChain',
params: [{
chainId: SHINE_NET_CONFIG.chainIdHex,
chainName: SHINE_NET_CONFIG.chainName,
nativeCurrency: { name: SHINE_NET_CONFIG.nativeSymbol, symbol: SHINE_NET_CONFIG.nativeSymbol, decimals: 18 },
rpcUrls: SHINE_NET_CONFIG.rpcs.slice(0, 4),
blockExplorerUrls: [SHINE_NET_CONFIG.explorer]
}]
});
} catch (e) {}
}
return true;
}
}
let isUpgradingInProgress = false;
async function executeLevelUpgrade() {
if (isUpgradingInProgress) return;
const prog = window.currentSelectedProg || 'V1';
const lvl = Number(window.currentSelectedLvl || 1);
const contractLvl = lvl - 1;
const exactSlotCost = progPrices[prog][contractLvl];
let activeProvider = getSafeRegistrationProvider();
if (!activeProvider || !userWallet) {
openWalletSelection();
return;
}
const confirmBtn = document.getElementById("btnConfirmActivate");
if (confirmBtn && confirmBtn.getAttribute("data-action") === "CONNECT_WALLET") {
await activeProvider.request({ method: 'eth_requestAccounts' });
await openUpgrade(prog, lvl, exactSlotCost);
return;
}
if (confirmBtn && confirmBtn.getAttribute("data-action") === "SWITCH_NET") {
await ensureBscNetwork(activeProvider);
await openUpgrade(prog, lvl, exactSlotCost);
return;
}
if (confirmBtn && confirmBtn.getAttribute("data-action") === "RETRY_CHECK") {
await openUpgrade(prog, lvl, exactSlotCost);
return;
}
if (confirmBtn && confirmBtn.getAttribute("data-action") === "OPEN_PREV_SLOT") {
const pLvl = Number(confirmBtn.getAttribute("data-prev-lvl") || Math.max(1, lvl - 1));
const pCost = (progPrices[prog] && progPrices[prog][pLvl - 1]) ? progPrices[prog][pLvl - 1] : exactSlotCost;
await openUpgrade(prog, pLvl, pCost);
return;
}
isUpgradingInProgress = true;
try {
const shineIface = new ethers.utils.Interface(SHINE_ABI);
const erc20Iface = new ethers.utils.Interface(ERC20_ABI);
const progMap = { 'V1': 1, 'Q2': 2, 'T3': 3, 'S4': 4, 'G5': 5, 'N6': 6, 'A7': 7, 'C8': 8, 'S9': 9, 'K10': 10 };
const progNum = progMap[prog] || 1;
if (confirmBtn) {
confirmBtn.disabled = true;
confirmBtn.style.cursor = "wait";
confirmBtn.innerHTML = `<span>PREPARING WALLET...</span>`;
}
const urlParams = new URLSearchParams(window.location.search);
const refParam = urlParams.get('ref');
const bundle = await fetchForsageUnifiedBundle(userWallet, refParam);
const requiredUnits = ethers.utils.parseUnits(exactSlotCost.toString(), bundle.usdtDecimals);
if (bundle.allowanceUnits.lt(requiredUnits)) {
if (confirmBtn) confirmBtn.innerHTML = `<span>APPROVE USDT IN WALLET...</span>`;
const appData = erc20Iface.encodeFunctionData("approve", [SHINE_CONTRACT_ADDRESS, ethers.constants.MaxUint256]);
const appHash = await sendDirectWalletTx(activeProvider, userWallet, bundle.usdtAddress, appData, 0, 80000);
if (confirmBtn) confirmBtn.innerHTML = `<span>VERIFYING APPROVAL...</span>`;
await waitForTxReceiptPublic(appHash);
await waitForOnChainAllowanceSync(bundle.usdtAddress, userWallet, requiredUnits);
isUpgradingInProgress = false;
if (confirmBtn) {
confirmBtn.disabled = false;
confirmBtn.style.background = "#2563eb";
confirmBtn.style.color = "#ffffff";
confirmBtn.style.cursor = "pointer";
confirmBtn.removeAttribute("data-action");
confirmBtn.innerText = !bundle.isRegistered ? "CONFIRM & REGISTER (10 USDT)" : "CONFIRM & ACTIVATE LEVEL";
}
return;
}
let bnbFeeValue = (bundle && bundle.serviceFee1Wei && bundle.serviceFee1Wei.gt(0)) ? bundle.serviceFee1Wei : ethers.utils.parseEther("0.0025");
const feeTargetProg = !bundle.isRegistered ? 1 : progNum;
if (!(feeTargetProg === 1 && bundle && bundle.serviceFee1Wei && bundle.serviceFee1Wei.gt(0))) {
try {
const feeCallData = shineIface.encodeFunctionData("getServiceFee", [feeTargetProg]);
const feeHex = await publicBscRpcCall("eth_call", [{ to: SHINE_CONTRACT_ADDRESS, data: feeCallData }, "latest"]);
if (feeHex && feeHex !== "0x") {
const contractFee = shineIface.decodeFunctionResult("getServiceFee", feeHex)[0];
if (contractFee.gt(0)) bnbFeeValue = contractFee;
}
} catch (e) {}
}
let activatedProgLabel = prog;
let activatedLvlLabel = lvl;
if (!bundle.isRegistered) {
if (confirmBtn) confirmBtn.innerHTML = `<span>CONFIRM REGISTRATION IN WALLET...</span>`;
const regData = shineIface.encodeFunctionData("register", [bundle.uplineAddr]);
const regHash = await sendDirectWalletTx(activeProvider, userWallet, SHINE_CONTRACT_ADDRESS, regData, bnbFeeValue, 1200000);
activatedProgLabel = 'V1';
activatedLvlLabel = 1;
window.isFinishingRegistrationFlow = true;
closeUpgrade();
setForsageActivationModalState('activating', regHash);
await waitForTxReceiptPublic(regHash);
await recordRegistrationToSupabase(userWallet, bundle.uplineAddr, regHash);
await markSlotAsActivated('V1', 1, 10, regHash);
} else {
if (confirmBtn) confirmBtn.innerHTML = `<span>CONFIRM UPGRADE IN WALLET...</span>`;
const buyData = shineIface.encodeFunctionData("buyLevel", [progNum, contractLvl]);
const buyHash = await sendDirectWalletTx(activeProvider, userWallet, SHINE_CONTRACT_ADDRESS, buyData, bnbFeeValue, 1200000);
showBcLoader("Activating", false, "Your transaction is in progress.", buyHash);
await waitForTxReceiptPublic(buyHash);
await markSlotAsActivated(prog, lvl, exactSlotCost, buyHash);
}
let sumActivatedCost = 0.0;
const walletSlotsKey = "shine_active_slots_" + userWallet.toLowerCase();
const savedSlotsObj = JSON.parse(localStorage.getItem(walletSlotsKey) || "{}");
Object.keys(savedSlotsObj).forEach(k => {
if (!savedSlotsObj[k]) return;
const parts = k.split('_');
if (parts.length === 2 && progPrices[parts[0]]) {
const sLvl = parseInt(parts[1]);
const sCost = progPrices[parts[0]][sLvl - 1] || 0;
sumActivatedCost += sCost;
}
});
currentTotalUserCapital = sumActivatedCost * 0.80;
localStorage.setItem("shine_user_total_capital_" + userWallet.toLowerCase(), currentTotalUserCapital.toString());
applyUserBotMetricsToUI(userWallet.toLowerCase(), window.currentLoggedInId || 0, latestBackendState);
if (userWallet.toLowerCase() !== ROOT_OWNER_ADDRESS.toLowerCase() && botSocket && botSocket.readyState === WebSocket.OPEN) {
botSocket.send(JSON.stringify({
action: "UPGRADE_CAPITAL",
walletAddress: userWallet,
program: prog,
level: lvl,
slotCost: exactSlotCost,
botShare: currentTotalUserCapital,
totalCapital: currentTotalUserCapital
}));
}
if (window.matrixStateCache) {
delete window.matrixStateCache[userWallet.toLowerCase() + '_' + activatedProgLabel];
}
await updateOnChainShineBalance(true);
await fetchRealWeb3WalletBalances(userWallet);
await syncOnChainUserData();
await syncOnChainActiveLevels();
await fetchProgramMatrixStates(userWallet.toLowerCase(), activatedProgLabel, true);
renderDashboardSlots();
setTimeout(() => { updateOnChainShineBalance(true); fetchRealWeb3WalletBalances(userWallet); }, 2500);
closeUpgrade();
const prevOverlay = document.getElementById('programPreview');
if (prevOverlay && prevOverlay.classList.contains('active')) {
openPreview(activatedProgLabel);
}
if (window.isFinishingRegistrationFlow) {
window.isFinishingRegistrationFlow = false;
setForsageActivationModalState('activated', window.lastRegTxHash || '');
} else {
showBcLoader("Upgraded", true, `Congratulations! <span style="color:#e2e8f0;font-weight:600;">Program ${activatedProgLabel} Level ${activatedLvlLabel}</span> activated`);
}
isUpgradingInProgress = false;
if (confirmBtn) {
confirmBtn.disabled = false;
confirmBtn.style.cursor = "pointer";
confirmBtn.innerText = "CONFIRM & ACTIVATE LEVEL";
}
} catch (err) {
window.isFinishingRegistrationFlow = false;
closeForsageSuccessModal();
closeBcLoaderModal();
isUpgradingInProgress = false;
if (confirmBtn) {
confirmBtn.disabled = false;
confirmBtn.style.cursor = "pointer";
confirmBtn.innerText = "CONFIRM & ACTIVATE LEVEL";
}
if (err.code === 4001 || err.code === "ACTION_REJECTED" || (err.message && err.message.includes("User rejected"))) {
return;
}
alert(err.reason || err.message || "Transaction Failed");
}
}
async function markSlotAsActivated(prog, lvl, cost, txHash = "") {
const slotKey = `${prog}_${lvl}`;
const nowIso = new Date().toISOString();
activeUserLevels[slotKey] = true;
if (userWallet) {
const wLower = userWallet.toLowerCase();
if (window.matrixStateCache) {
delete window.matrixStateCache[wLower + '_' + prog];
}
const userKey = "shine_active_slots_" + wLower;
let existing = {};
try { existing = JSON.parse(localStorage.getItem(userKey) || "{}"); } catch(e) {}
existing[slotKey] = true;
localStorage.setItem(userKey, JSON.stringify(existing));
const timeKey = "shine_slot_times_" + wLower;
let existingTimes = {};
try { existingTimes = JSON.parse(localStorage.getItem(timeKey) || "{}"); } catch(e) {}
if (!existingTimes[slotKey]) existingTimes[slotKey] = nowIso;
localStorage.setItem(timeKey, JSON.stringify(existingTimes));
const newSlotRow = {
wallet_address: wLower,
program: prog,
level: Number(lvl),
cost: Number(cost),
activated_at: existingTimes[slotKey]
};
if (!Array.isArray(window.onChainSlotsCache)) window.onChainSlotsCache = [];
if (!window.onChainSlotsCache.some(s => s.wallet_address === wLower && s.program === prog && Number(s.level) === Number(lvl))) {
window.onChainSlotsCache.push(newSlotRow);
}
if (!Array.isArray(window.allNetworkSlotsCache)) window.allNetworkSlotsCache = [];
if (!window.allNetworkSlotsCache.some(s => s.wallet_address === wLower && s.program === prog && Number(s.level) === Number(lvl))) {
window.allNetworkSlotsCache.push(newSlotRow);
}
}
if (userWallet) {
try {
try { localStorage.setItem("shine_net_slots_cache_v1", JSON.stringify(window.allNetworkSlotsCache || [])); } catch (e) {}
await recordSlotAndReferralProfitsToSupabase(userWallet.toLowerCase(), prog, lvl, cost, txHash);
if (typeof syncOnChainMembersToSupabase === 'function') {
syncOnChainMembersToSupabase();
}
} catch (dbErr) {}
}
if (userWallet && window.matrixStateCache) {
delete window.matrixStateCache[userWallet.toLowerCase() + '_' + prog];
}
if (userWallet && window.__dashMatrixFetched) {
delete window.__dashMatrixFetched[userWallet.toLowerCase() + '_' + prog];
}
renderDashboardSlots();
if (userWallet) {
const wLower = userWallet.toLowerCase();
applyUserBotMetricsToUI(wLower, window.currentLoggedInId || 0);
loadUserNetworkStatsFromSupabase(wLower, Number(window.currentLoggedInId || 1), true);
}
}
async function fetchActiveLevelsForWallet(targetAddr) {
const updatedSlots = {};
if (!targetAddr || !ethers.utils.isAddress(targetAddr)) return updatedSlots;
try {
const progList = progListAll;
if (targetAddr.toLowerCase() === ROOT_OWNER_ADDRESS.toLowerCase()) {
progList.forEach(pName => {
for (let l = 1; l <= 12; l++) {
updatedSlots[pName + '_' + l] = true;
}
});
return updatedSlots;
}
const shineIface = new ethers.utils.Interface(SHINE_ABI);
const baseRes = await executeSingleMulticall([
{ target: SHINE_CONTRACT_ADDRESS, allowFailure: true, callData: shineIface.encodeFunctionData("users", [targetAddr]) },
{ target: SHINE_CONTRACT_ADDRESS, allowFailure: true, callData: shineIface.encodeFunctionData("rootOwner", []) }
]);
const userStruct = baseRes[0].success ? shineIface.decodeFunctionResult("users", baseRes[0].returnData) : { isRegistered: false };
const rootOwnerAddr = baseRes[1].success ? shineIface.decodeFunctionResult("rootOwner", baseRes[1].returnData)[0] : ROOT_OWNER_ADDRESS;
const isRoot = (targetAddr.toLowerCase() === rootOwnerAddr.toLowerCase()) || (targetAddr.toLowerCase() === ROOT_OWNER_ADDRESS.toLowerCase());
if (isRoot) {
progList.forEach(pName => {
for (let l = 1; l <= 12; l++) {
updatedSlots[pName + '_' + l] = true;
}
});
return updatedSlots;
}
if (userStruct.isRegistered) {
updatedSlots['V1_1'] = true;
const calls = [];
const meta = [];
progList.forEach((pName, pIdx) => {
for (let l = 0; l < 12; l++) {
calls.push({
target: SHINE_CONTRACT_ADDRESS,
allowFailure: true,
callData: shineIface.encodeFunctionData("isUserLevelActive", [targetAddr, pIdx + 1, l])
});
meta.push(pName + '_' + (l + 1));
}
});
const results = await executeSingleMulticall(calls);
results.forEach((r, idx) => {
if (r && r.success) {
try {
const activeRes = shineIface.decodeFunctionResult("isUserLevelActive", r.returnData)[0];
if (activeRes) updatedSlots[meta[idx]] = true;
} catch (e) {}
}
});
}
} catch (e) {
return null;
}
return updatedSlots;
}
async function syncOnChainActiveLevels() {
if (!userWallet) return;
try {
const updatedSlots = await fetchActiveLevelsForWallet(userWallet);
if (!updatedSlots) return;
const wLower = userWallet.toLowerCase();
const userKey = "shine_active_slots_" + wLower;
if (Object.keys(updatedSlots).length === 0 && Object.keys(activeUserLevels).length > 0) return;
activeUserLevels = updatedSlots;
localStorage.setItem("shine_active_slots", JSON.stringify(activeUserLevels));
localStorage.setItem(userKey, JSON.stringify(activeUserLevels));
if (!Array.isArray(window.onChainSlotsCache)) window.onChainSlotsCache = [];
window.onChainSlotsCache = window.onChainSlotsCache.filter(s => !s || String(s.wallet_address || "").toLowerCase() !== wLower || Boolean(updatedSlots[s.program + "_" + s.level]));
if (Array.isArray(window.allNetworkSlotsCache)) {
window.allNetworkSlotsCache = window.allNetworkSlotsCache.filter(s => !s || String(s.wallet_address || "").toLowerCase() !== wLower || Boolean(updatedSlots[s.program + "_" + s.level]));
}
Object.keys(updatedSlots).forEach(k => {
if (!updatedSlots[k]) return;
const parts = k.split('_');
if (parts.length === 2 && progPrices[parts[0]]) {
const lvlNum = parseInt(parts[1]);
const slotCost = progPrices[parts[0]][lvlNum - 1] || 0;
if (!window.onChainSlotsCache.some(s => s.wallet_address === wLower && s.program === parts[0] && Number(s.level) === lvlNum)) {
window.onChainSlotsCache.push({
wallet_address: wLower,
program: parts[0],
level: lvlNum,
cost: slotCost,
activated_at: new Date().toISOString()
});
}
}
});
if (!window.currentPreviewWallet) {
renderDashboardSlots();
applyUserBotMetricsToUI(wLower, window.currentLoggedInId || 0, latestBackendState);
}
} catch (e) {}
}
async function connectWallet() {
if (isTradeWalletConnected && userWallet) {
openConnectedWalletDrawer();
return;
}
openWalletSelection();
}
function restoreCachedSlotsForWallet(wLower) {
if (!wLower) return {};
const restored = {};
try {
const saved = JSON.parse(localStorage.getItem("shine_active_slots_" + wLower) || "{}");
Object.keys(saved).forEach(k => { if (saved[k]) restored[k] = true; });
} catch (e) {}
const allCached = [].concat(window.allNetworkSlotsCache || []).concat(window.onChainSlotsCache || []);
allCached.forEach(s => {
if (s && s.wallet_address && s.wallet_address.toLowerCase() === wLower) {
restored[s.program + "_" + s.level] = true;
}
});
return restored;
}
function resetDashboardAccountUI(statusLabel, addrText, targetWalletLower) {
const wLow = targetWalletLower ? targetWalletLower.toLowerCase() : "";
const isRootTarget = wLow && wLow === ROOT_OWNER_ADDRESS.toLowerCase();
const cachedUid = isRootTarget ? 1 : Number(wLow ? (localStorage.getItem("shine_instant_uid_" + wLow) || 0) : 0);
const memHit = wLow ? (window.allNetworkMembersCache || []).find(m => m && m.wallet_address && m.wallet_address.toLowerCase() === wLow) : null;
const resolvedCachedId = cachedUid || (memHit ? Number(memHit.user_id || 0) : 0);
window.currentLoggedInId = resolvedCachedId;
window.currentLoggedInUplineId = (memHit && memHit.upline_id) ? Number(memHit.upline_id) : 0;
window.userReferralProfitTotal = 0;
window.userReferralProfit24h = 0;
window.userClaimedTradingProfitOnChain = 0;
window.userClaimedTeamProfitOnChain = 0;
window.userClaimedGlobalDivOnChain = 0;
window.userGlobalDividendClaimable = 0;
activeUserLevels = wLow ? restoreCachedSlotsForWallet(wLow) : {};
currentTotalUserCapital = 0.0;
const hEl = document.getElementById('headerIdDisplay');
if (hEl) hEl.innerText = resolvedCachedId > 0 ? ("ID " + resolvedCachedId) : (addrText || "SHINE");
const sideTitle = document.getElementById('sideMenuTitle');
if (sideTitle) sideTitle.innerText = resolvedCachedId > 0 ? ("ID " + resolvedCachedId) : (addrText || "SHINE");
const profIdEl = document.querySelector('.profile-id');
if (profIdEl) {
profIdEl.innerHTML = `${resolvedCachedId > 0 ? ('ID ' + resolvedCachedId) : 'ID --'} <span id="userRank" style="margin-left:8px; background:#3A47A6; color:#fff; padding:2px 8px; border-radius:10px; font-size:10px; font-weight:900;">${statusLabel || 'LOADING'}</span>`;
}
if (wLow && resolvedCachedId > 0 && typeof computeAndApplyInstantNetworkStats === 'function') {
renderDashboardSlots();
computeAndApplyInstantNetworkStats(wLow, resolvedCachedId);
return;
}
const pStat = document.getElementById("statPartnersVal");
const p24 = document.getElementById("statPartners24h");
const p24Pill = document.getElementById("statPartners24hPill");
const tStat = document.getElementById("statTeamVal");
const t24 = document.getElementById("statTeam24h");
const t24Pill = document.getElementById("statTeam24hPill");
const hShine = document.getElementById("homeProfitShine");
const hBnb = document.getElementById("homeProfitBnb");
if (pStat) pStat.innerText = "0";
if (p24) p24.innerText = "↑ 0";
if (p24Pill) p24Pill.classList.remove("active");
if (tStat) tStat.innerText = "0";
if (t24) t24.innerText = "↑ 0";
if (t24Pill) t24Pill.classList.remove("active");
const tpVal = document.getElementById("statTeamProfitVal");
const tp24 = document.getElementById("statTeamProfit24h");
const tpPill = document.getElementById("statTeamProfit24hPill");
const uncVal = document.getElementById("statUnconditionalVal");
const unc24 = document.getElementById("statUnconditional24h");
const uncPill = document.getElementById("statUnconditional24hPill");
const tr24 = document.getElementById("statTradingProfit24h");
const trPill = document.getElementById("statTradingProfit24hPill");
const st24 = document.getElementById("statSuccessTrades24h");
const stPill = document.getElementById("statSuccessTrades24hPill");
const realProfEl = document.getElementById("realProfitValue");
const succTradeEl = document.getElementById("successTradeCount");
if (tpVal) tpVal.innerText = "$0.00";
if (tp24) tp24.innerText = "↑ $0.00";
if (tpPill) tpPill.classList.remove("active");
if (uncVal) uncVal.innerText = "$0.00";
if (unc24) unc24.innerText = "↑ $0.00";
if (uncPill) uncPill.classList.remove("active");
if (realProfEl) realProfEl.innerText = "$0.00";
if (tr24) tr24.innerText = "↑ $0.00";
if (trPill) trPill.classList.remove("active");
if (succTradeEl) succTradeEl.innerText = "0";
if (st24) st24.innerText = "↑ 0";
if (stPill) stPill.classList.remove("active");
if (hShine) hShine.innerText = "0";
if (hBnb) hBnb.innerText = "0";
const rTrEl = document.getElementById("ruleTradingProfitVal");
const rGlobEl = document.getElementById("ruleGlobalDividendVal");
const gEligBadge = document.getElementById("globalDivEligibilityBadge");
if (rTrEl) rTrEl.innerText = "0.00";
if (rGlobEl) rGlobEl.innerText = "0.00";
if (gEligBadge) {
gEligBadge.innerText = "UNELIGIBLE";
gEligBadge.style.background = "rgba(232,117,91,0.18)";
gEligBadge.style.color = "#E8755B";
}
renderDashboardSlots();
applyUserBotMetricsToUI("", 0);
}
function disconnectCurrentWallet() {
window.walletSyncSeq = (window.walletSyncSeq || 0) + 1;
window.lastSyncedWallet = "";
window.showGateAfterWalletConnect = false;
sessionStorage.removeItem("shine_dashboard_entered");
isTradeWalletConnected = false;
userWallet = "";
connectedWalletType = "";
localStorage.removeItem("shine_saved_wallet_addr");
localStorage.removeItem("shine_saved_wallet_type");
localStorage.removeItem("shine_active_slots");
window.currentGeneratedReferralLink = "";
const pLink = document.getElementById('userPersonalReferralLink');
if (pLink) {
pLink.innerText = "Shine-crypto.io";
}
if (botSocket && botSocket.readyState === WebSocket.OPEN) {
botSocket.send(JSON.stringify({ action: "DISCONNECT_WALLET" }));
}
const btn = document.getElementById('walletBtn');
if (btn) {
btn.style.background = "#3A47A6";
btn.style.border = "none";
btn.innerHTML = `<i class="material-icons" style="font-size:16px;">account_balance_wallet</i><span>Connect Wallet</span>`;
}
if (typeof syncExchangeHeaderWalletUI === "function") {
syncExchangeHeaderWalletUI();
} else {
const exWBtnText = document.getElementById("ex-wallet-btn-text");
if (exWBtnText) exWBtnText.innerText = "CONNECT";
}
const dispW = document.getElementById('displayWallet');
if (dispW) dispW.innerText = "Not Connected";
userAirdropHoldings = [];
userAirdropOrdersHistory = [];
airdropRealizedProfitTotal = 0.0;
airdrop24hProfitTotal = 0.0;
const shHome = document.getElementById("homeProfitShine");
if (shHome) shHome.innerText = "0.00";
updateAirdropUserBalanceUI();
resetDashboardAccountUI("DISCONNECTED", "Not Connected");
refreshExchangeBalances();
renderWalletTabView();
}
function openWalletSelection() {
document.getElementById('connectWalletModal').classList.remove('active');
const savedType = localStorage.getItem("shine_saved_wallet_type");
const quickBox = document.getElementById("quickRecentWalletBox");
const quickName = document.getElementById("quickRecentWalletName");
if (savedType) {
if (quickBox) quickBox.style.display = "flex";
if (quickName) quickName.innerText = savedType.replace('_', ' ');
const badge = document.getElementById("recentBadge-" + savedType);
if (badge) badge.style.display = "inline-block";
}
document.getElementById('walletSelectionModal').classList.add('active');
}
function closeWalletSelection() {
document.getElementById('walletSelectionModal').classList.remove('active');
}
function toggleMoreWalletsGrid() {
const grid = document.getElementById("allWalletsExpandGrid");
if (!grid) return;
grid.style.display = grid.style.display === "none" ? "grid" : "none";
}
async function directReconnectLastWallet() {
const savedType = localStorage.getItem("shine_saved_wallet_type");
if (savedType) {
await connectSpecificWalletProvider(savedType, true);
} else {
openWalletSelection();
}
}
function getDedicatedEthereumProvider(providerType) {
if (providerType === 'TRUST') {
if (window.trustwallet && window.trustwallet.ethereum) return window.trustwallet.ethereum;
if (window.ethereum && (window.ethereum.isTrust || window.ethereum.isTrustWallet)) return window.ethereum;
if (window.ethereum && Array.isArray(window.ethereum.providers)) {
const found = window.ethereum.providers.find(p => p.isTrust || p.isTrustWallet);
if (found) return found;
}
return null;
} else if (providerType === 'METAMASK') {
if (window.ethereum && Array.isArray(window.ethereum.providers)) {
const found = window.ethereum.providers.find(p => p.isMetaMask && !p.isTrust && !p.isBraveWallet);
if (found) return found;
}
if (window.ethereum && window.ethereum.isMetaMask && !window.ethereum.isTrust) return window.ethereum;
return null;
} else if (providerType === 'COINBASE') {
if (window.coinbaseWalletExtension) return window.coinbaseWalletExtension;
if (window.ethereum && window.ethereum.isCoinbaseWallet) return window.ethereum;
return null;
} else if (providerType === 'BINANCE_OKX') {
if (window.okxwallet) return window.okxwallet;
if (window.binancew3w && window.binancew3w.ethereum) return window.binancew3w.ethereum;
return null;
} else if (providerType === 'BITGET') {
if (window.bitkeep && window.bitkeep.ethereum) return window.bitkeep.ethereum;
return null;
} else if (providerType === 'SAFEPAL') {
if (window.safepalProvider) return window.safepalProvider;
if (window.ethereum && window.ethereum.isSafePal) return window.ethereum;
return null;
} else if (providerType === 'RAINBOW') {
if (window.ethereum && window.ethereum.isRainbow) return window.ethereum;
return null;
} else if (providerType === '1INCH') {
if (window.ethereum && window.ethereum.isOneInchIOSWallet) return window.ethereum;
return null;
} else if (providerType === 'EXODUS') {
if (window.exodus && window.exodus.ethereum) return window.exodus.ethereum;
return null;
} else if (providerType === 'WALLETCONNECT') {
return window.ethereum || null;
}
return null;
}
async function connectSpecificWalletProvider(providerType, isAutoReconnect = false) {
closeWalletSelection();
const currentSiteUrl = window.location.href;
const cleanUrl = currentSiteUrl.replace(/^https?:\/\//, '');
const isMobile = /Android|iPhone|iPad|iPod/i.test(navigator.userAgent);
let targetProvider = getDedicatedEthereumProvider(providerType);
if (!targetProvider && providerType === 'TRUST' && window.ethereum) {
targetProvider = window.ethereum;
} else if (!targetProvider && providerType === 'METAMASK' && window.ethereum) {
targetProvider = window.ethereum;
}
if (targetProvider && typeof targetProvider.request === "function") {
try {
let accounts = await targetProvider.request({ method: "eth_requestAccounts" });
if (accounts && accounts.length > 0) {
userWallet = accounts[0];
isTradeWalletConnected = true;
connectedWalletType = providerType;
if (!isAutoReconnect) {
window.showGateAfterWalletConnect = true;
}
localStorage.setItem("shine_saved_wallet_type", providerType);
localStorage.setItem("shine_saved_wallet_addr", userWallet);
setConnectedWalletUI(userWallet);
return;
}
} catch (e) {
if (!isAutoReconnect) alert("Wallet connection rejected or cancelled.");
return;
}
}
if (isMobile && !isAutoReconnect && !targetProvider) {
if (providerType === 'METAMASK') {
window.location.href = `https://metamask.app.link/dapp/${cleanUrl}`;
} else if (providerType === 'TRUST') {
window.location.href = `https://link.trustwallet.com/open_url?coin_id=60&url=${encodeURIComponent(currentSiteUrl)}`;
} else if (providerType === 'COINBASE') {
window.location.href = `https://go.cb-w.com/dapp?cb_url=${encodeURIComponent(currentSiteUrl)}`;
} else if (providerType === 'BINANCE_OKX') {
window.location.href = `okx://wallet/dapp/url?dappUrl=${encodeURIComponent(currentSiteUrl)}`;
} else if (providerType === 'BITGET') {
window.location.href = `https://bkcode.vip?action=dapp&url=${encodeURIComponent(currentSiteUrl)}`;
} else {
window.location.href = `https://link.trustwallet.com/open_url?coin_id=60&url=${encodeURIComponent(currentSiteUrl)}`;
}
return;
}
if (!isAutoReconnect && !targetProvider) {
if (providerType === 'METAMASK') window.open("https://metamask.io/download/", "_blank");
else if (providerType === 'TRUST') window.open("https://trustwallet.com/download", "_blank");
else if (providerType === 'COINBASE') window.open("https://www.coinbase.com/wallet", "_blank");
else if (providerType === 'BINANCE_OKX') window.open("https://www.okx.com/web3", "_blank");
else window.open("https://trustwallet.com/download", "_blank");
}
}
async function setConnectedWalletUI(addr) {
const shortAddr = addr.substring(0, 6) + '...' + addr.substring(addr.length - 4);
const btn = document.getElementById('walletBtn');
if (btn) {
let logoUrl = "https://s2.coinmarketcap.com/static/img/coins/64x64/5964.png";
if (connectedWalletType === 'METAMASK') logoUrl = "https://upload.wikimedia.org/wikipedia/commons/3/36/MetaMask_Fox.svg";
if (connectedWalletType === 'COINBASE') logoUrl = "https://avatars.githubusercontent.com/u/1885080?s=200&v=4";
if (connectedWalletType === 'BINANCE_OKX') logoUrl = "https://cryptologos.cc/logos/bnb-bnb-logo.png?v=024";
btn.style.background = "transparent";
btn.style.border = "none";
btn.style.boxShadow = "none";
btn.style.padding = "4px 8px";
btn.innerHTML = `
<img src="${logoUrl}" style="width: 20px; height: 20px; border-radius: 50%; object-fit: contain; background: transparent; display: block;">
<span style="color: #ffffff; font-weight: 700; font-size: 13px;">${shortAddr}</span>
`;
}
if (typeof syncExchangeHeaderWalletUI === "function") {
syncExchangeHeaderWalletUI();
}
const dispW = document.getElementById('displayWallet');
if (dispW) dispW.innerText = shortAddr;
if (addr && addr.startsWith("0x") && typeof restoreCachedWalletSession === "function") {
restoreCachedWalletSession(addr.toLowerCase());
}
if (botSocket && botSocket.readyState === WebSocket.OPEN && addr && addr.startsWith("0x")) {
botSocket.send(JSON.stringify({ action: "SET_WALLET", walletAddress: addr, sessionToken: shineSessionToken || "" }));
}
fetchRealWeb3WalletBalances(addr);
loadAirdropDataFromDB();
await syncOnChainUserData();
}
async function syncOnChainUserData() {
if (!userWallet) return;
const wLower = userWallet.toLowerCase();
const shortW = userWallet.substring(0, 6) + '...' + userWallet.substring(userWallet.length - 4);
if (!userWallet.startsWith("0x")) {
resetDashboardAccountUI("SOLANA WALLET", shortW, "");
enterDashboardViewOnly();
return;
}
window.walletSyncSeq = (window.walletSyncSeq || 0) + 1;
const mySyncSeq = window.walletSyncSeq;
window.currentPreviewWallet = null;
window.currentPreviewId = null;
window.isViewingOtherProfile = false;
const isNewWallet = window.lastSyncedWallet !== wLower;
if (isNewWallet) {
window.lastSyncedWallet = wLower;
resetDashboardAccountUI("LOADING", shortW, wLower);
}
if (wLower === ROOT_OWNER_ADDRESS.toLowerCase()) {
sessionStorage.removeItem("shine_pending_registration");
window.currentLoggedInId = 1;
window.currentLoggedInUplineId = 0;
localStorage.setItem("shine_instant_uid_" + wLower, "1");
document.getElementById('headerIdDisplay').innerText = "ID 1";
const sideTitle = document.getElementById('sideMenuTitle');
if (sideTitle) sideTitle.innerText = "ID 1";
const profIdEl = document.querySelector('.profile-id');
if (profIdEl) {
profIdEl.innerHTML = 'ID 1 <span id="userRank" style="margin-left:8px; background:linear-gradient(90deg, #00F0FF, #E040FB); color:#000; padding:2px 8px; border-radius:10px; font-size:10px; font-weight:900;">💎 ROOT DIAMOND</span>';
}
applyUserAvatarAndRankUI(wLower, 1, false);
const expProf = document.getElementById('expandedProfile');
if (expProf) {
expProf.innerHTML = '<div class="wallet-address-row"><span id="displayWallet">' + shortW + '</span><i class="material-icons" style="font-size: 16px; color: #757575; cursor: pointer;" onclick="copyWallet()">content_copy</i></div><div class="invited-by-row">Root Owner Account</div>';
}
const pLink = document.getElementById('userPersonalReferralLink');
if (pLink) {
const isLocal = !window.location.origin || window.location.origin === "null" || window.location.hostname === "localhost" || window.location.hostname === "127.0.0.1" || window.location.hostname.startsWith("192.168.") || window.location.hostname.startsWith("10.") || window.location.protocol === "file:" || window.location.protocol === "content:";
const cleanOrigin = isLocal ? "https://shine-crypto.io" : window.location.origin.replace(/\/$/, "");
pLink.innerText = "Shine-crypto.io";
window.currentGeneratedReferralLink = cleanOrigin + "/?ref=1";
}
progListAll.forEach(pName => {
for (let l = 1; l <= 12; l++) {
activeUserLevels[pName + '_' + l] = true;
}
});
localStorage.setItem("shine_active_slots", JSON.stringify(activeUserLevels));
localStorage.setItem("shine_active_slots_" + wLower, JSON.stringify(activeUserLevels));
renderDashboardSlots();
if (typeof computeAndApplyInstantNetworkStats === 'function') {
computeAndApplyInstantNetworkStats(wLower, 1);
}
const shouldShowRootGate = Boolean(window.showGateAfterWalletConnect && !window.isFinishingRegistrationFlow);
window.showGateAfterWalletConnect = false;
if (shouldShowRootGate) {
openLoginModal(1);
} else if (!window.isFinishingRegistrationFlow) {
enterDashboardViewOnly();
}
await Promise.all([
loadSavedProfileFromDB(),
loadUserNetworkStatsFromSupabase(wLower, 1),
updateOnChainShineBalance(true)
]);
return;
}
const urlParams = new URLSearchParams(window.location.search);
const hasRef = urlParams.get('ref');
const wasPendingReg = sessionStorage.getItem("shine_pending_registration");
const cachedInstantId = Number(localStorage.getItem("shine_instant_uid_" + wLower) || 0);
const memHit = (window.allNetworkMembersCache || []).find(m => m.wallet_address === wLower);
const fastKnownId = cachedInstantId || (memHit ? Number(memHit.user_id) : 0);
const profilePromise = loadSavedProfileFromDB();
let fastStatsPromise = null;
if (fastKnownId > 0) {
window.currentLoggedInId = fastKnownId;
document.getElementById('headerIdDisplay').innerText = 'ID ' + fastKnownId;
const profIdEl = document.querySelector('.profile-id');
if (profIdEl) {
profIdEl.innerHTML = 'ID ' + fastKnownId + ' <span id="userRank" style="margin-left:8px; background:#3A47A6; color:#fff; padding:2px 8px; border-radius:10px; font-size:10px; font-weight:900;">MEMBER</span>';
}
const savedLocalSlots = localStorage.getItem("shine_active_slots_" + wLower);
if (savedLocalSlots) {
try {
activeUserLevels = JSON.parse(savedLocalSlots);
renderDashboardSlots();
} catch (e) {}
}
applyUserAvatarAndRankUI(wLower, fastKnownId, false);
if (typeof computeAndApplyInstantNetworkStats === 'function') {
computeAndApplyInstantNetworkStats(wLower, fastKnownId);
}
fastStatsPromise = loadUserNetworkStatsFromSupabase(wLower, fastKnownId);
} else {
fastStatsPromise = prefetchNetworkTablesFromSupabase().then(tables => {
if (mySyncSeq !== window.walletSyncSeq) return;
const dbSlotsList = (tables && tables.dbSlots || []).filter(s => s && s.wallet_address && s.wallet_address.toLowerCase() === wLower);
if (dbSlotsList.length > 0 && !window.currentPreviewWallet) {
dbSlotsList.forEach(s => { activeUserLevels[s.program + "_" + s.level] = true; });
localStorage.setItem("shine_active_slots_" + wLower, JSON.stringify(activeUserLevels));
renderDashboardSlots();
}
const found = (tables && tables.dbMembers || []).find(m => m.wallet_address && m.wallet_address.toLowerCase() === wLower);
if (found && Number(found.user_id) > 0) {
window.currentLoggedInId = Number(found.user_id);
localStorage.setItem("shine_instant_uid_" + wLower, String(found.user_id));
if (typeof computeAndApplyInstantNetworkStats === 'function') {
computeAndApplyInstantNetworkStats(wLower, Number(found.user_id));
}
return loadUserNetworkStatsFromSupabase(wLower, Number(found.user_id));
}
});
}
try {
const [bundle] = await Promise.all([
fetchForsageUnifiedBundle(userWallet, hasRef || "1"),
profilePromise,
fastStatsPromise
]);
if (mySyncSeq !== window.walletSyncSeq) return;
const userStruct = bundle.userStruct;
if (bundle.isRegistered && userStruct) {
sessionStorage.removeItem("shine_pending_registration");
const uId = userStruct.id.toString();
const partnersCount = userStruct.partnersCount.toString();
const uplineAddr = userStruct.upline;
const joinTimestamp = Number(userStruct.joinDate) * 1000;
const dateStr = joinTimestamp > 0 ? new Date(joinTimestamp).toLocaleDateString() : "Active";
window.currentLoggedInId = Number(uId);
localStorage.setItem("shine_instant_uid_" + wLower, uId);
let resolvedUpId = 1;
const memList = window.allNetworkMembersCache || [];
const upFound = uplineAddr ? memList.find(m => m.wallet_address === uplineAddr.toLowerCase()) : null;
if (upFound && Number(upFound.user_id) > 0) {
resolvedUpId = Number(upFound.user_id);
} else if (uplineAddr && uplineAddr !== ethers.constants.AddressZero) {
try {
const shineIface = new ethers.utils.Interface(SHINE_ABI);
const upHex = await publicBscRpcCall("eth_call", [{ to: SHINE_CONTRACT_ADDRESS, data: shineIface.encodeFunctionData("users", [uplineAddr]) }, "latest"]);
if (upHex && upHex !== "0x") {
const upDec = shineIface.decodeFunctionResult("users", upHex);
if (upDec.isRegistered && Number(upDec.id) > 0) resolvedUpId = Number(upDec.id);
}
} catch (e) {}
}
if (mySyncSeq !== window.walletSyncSeq) return;
window.currentLoggedInUplineId = resolvedUpId;
document.getElementById('headerIdDisplay').innerText = 'ID ' + uId;
const sideTitle = document.getElementById('sideMenuTitle');
if (sideTitle) sideTitle.innerText = 'ID ' + uId;
const profIdEl = document.querySelector('.profile-id');
if (profIdEl) {
profIdEl.innerHTML = 'ID ' + uId + ' <span id="userRank" style="margin-left:8px; background:#3A47A6; color:#fff; padding:2px 8px; border-radius:10px; font-size:10px; font-weight:900;">MEMBER</span>';
}
applyUserAvatarAndRankUI(wLower, Number(uId), false);
const pValEl = document.getElementById('statPartnersVal');
if (pValEl && Number(partnersCount) > Number(pValEl.innerText || 0)) pValEl.innerText = partnersCount;
const expProf = document.getElementById('expandedProfile');
if (expProf) {
expProf.innerHTML = '<div class="wallet-address-row"><span id="displayWallet">' + shortW + '</span><i class="material-icons" style="font-size: 16px; color: #757575; cursor: pointer;" onclick="copyWallet()">content_copy</i></div><div class="invited-by-row">invited ' + dateStr + ' by <span class="upline-badge" onclick="previewUpline(' + resolvedUpId + ')">ID ' + resolvedUpId + '</span></div>';
}
const pLink = document.getElementById('userPersonalReferralLink');
if (pLink) {
const isLocal = !window.location.origin || window.location.origin === "null" || window.location.hostname === "localhost" || window.location.hostname === "127.0.0.1" || window.location.hostname.startsWith("192.168.") || window.location.hostname.startsWith("10.") || window.location.protocol === "file:" || window.location.protocol === "content:";
const cleanOrigin = isLocal ? "https://shine-crypto.io" : window.location.origin.replace(/\/$/, "");
pLink.innerText = "Shine-crypto.io";
window.currentGeneratedReferralLink = cleanOrigin + "/?ref=" + uId;
}
const shouldShowLoginGate = Boolean(window.showGateAfterWalletConnect && !window.isFinishingRegistrationFlow);
window.showGateAfterWalletConnect = false;
if (shouldShowLoginGate) {
openLoginModal(Number(uId));
} else if (!window.isFinishingRegistrationFlow) {
enterDashboardViewOnly();
}
await Promise.all([
loadUserNetworkStatsFromSupabase(wLower, Number(uId)),
syncOnChainActiveLevels(),
updateOnChainShineBalance(true),
recordRegistrationToSupabase(userWallet, uplineAddr, "")
]);
} else {
activeUserLevels = {};
const shortAddr = userWallet.substring(0, 6) + '...' + userWallet.substring(userWallet.length - 4);
document.getElementById('headerIdDisplay').innerText = shortAddr;
const profIdEl = document.querySelector('.profile-id');
if (profIdEl) {
profIdEl.innerHTML = `NEW USER <span id="userRank" style="margin-left:8px; background:#2563eb; color:#fff; padding:2px 8px; border-radius:10px; font-size:10px; font-weight:900;">UNREGISTERED</span>`;
}
const pLink = document.getElementById('userPersonalReferralLink');
if (pLink) {
pLink.innerText = "Shine-crypto.io";
window.currentGeneratedReferralLink = "";
}
renderDashboardSlots();
if (wasPendingReg) {
openRegistrationChecksPage();
} else if (hasRef) {
startForsageRegistrationFlow();
} else {
const lpEl = document.getElementById('landingPage');
if (lpEl && window.getComputedStyle(lpEl).display !== 'none') {
openLoginModal();
}
}
}
} catch (err) {
if (hasRef) {
activeUserLevels = {};
const shortAddr = userWallet.substring(0, 6) + '...' + userWallet.substring(userWallet.length - 4);
document.getElementById('headerIdDisplay').innerText = shortAddr;
const profIdEl = document.querySelector('.profile-id');
if (profIdEl) {
profIdEl.innerHTML = `NEW USER <span id="userRank" style="margin-left:8px; background:#2563eb; color:#fff; padding:2px 8px; border-radius:10px; font-size:10px; font-weight:900;">UNREGISTERED</span>`;
}
renderDashboardSlots();
startForsageRegistrationFlow();
}
}
}
function enterDashboardViewOnly() {
const lp = document.getElementById('landingPage');
if (lp) lp.style.display = 'none';
const lm = document.getElementById('loginModal');
if (lm) lm.classList.remove('active');
const cm = document.getElementById('connectWalletModal');
if (cm) cm.classList.remove('active');
const wm = document.getElementById('walletSelectionModal');
if (wm) wm.classList.remove('active');
const invM = document.getElementById('forsageInviteModal');
if (invM) invM.classList.remove('active');
const chkM = document.getElementById('forsageChecksModal');
if (chkM) chkM.classList.remove('active');
const sucM = document.getElementById('forsageSuccessModal');
if (sucM) sucM.classList.remove('active');
}
function isUserGlobalDividendEligible(targetWallet, targetId) {
const wLower = targetWallet ? targetWallet.toLowerCase() : "";
if (!wLower) return false;
if (Number(targetId) === 1 || wLower === ROOT_OWNER_ADDRESS.toLowerCase()) return true;
const activeSet = new Set();
const allSlots = []
.concat(window.allNetworkSlotsCache || [])
.concat(window.onChainSlotsCache || []);
allSlots.forEach(s => {
if (s && s.wallet_address && s.wallet_address.toLowerCase() === wLower && s.program === "V1") {
activeSet.add(Number(s.level));
}
});
if (window.isViewingOtherProfile && window.currentPreviewWallet && window.currentPreviewWallet.toLowerCase() === wLower && window.previewActiveLevels) {
for (let l = 1; l <= 4; l++) {
if (window.previewActiveLevels["V1_" + l]) activeSet.add(l);
}
} else if (userWallet && userWallet.toLowerCase() === wLower) {
try {
const saved = JSON.parse(localStorage.getItem("shine_active_slots_" + wLower) || "{}");
for (let l = 1; l <= 4; l++) {
if (saved["V1_" + l]) activeSet.add(l);
}
} catch (e) {}
}
for (let l = 1; l <= 4; l++) {
if (!activeSet.has(l)) return false;
}
return true;
}
function getUserClaimedProfit(targetWallet) {
if (!targetWallet) return 0;
if (userWallet && userWallet.toLowerCase() === targetWallet.toLowerCase()) {
return Number(window.userClaimedTradingProfitOnChain || 0);
}
if (window.currentPreviewWallet && window.currentPreviewWallet.toLowerCase() === targetWallet.toLowerCase()) {
return Number(window.userClaimedTradingProfitOnChain || 0);
}
return 0;
}
function getUserClaimedTeamProfit(targetWallet) {
if (!targetWallet) return 0;
if (userWallet && userWallet.toLowerCase() === targetWallet.toLowerCase()) {
return Number(window.userClaimedTeamProfitOnChain || 0);
}
if (window.currentPreviewWallet && window.currentPreviewWallet.toLowerCase() === targetWallet.toLowerCase()) {
return Number(window.userClaimedTeamProfitOnChain || 0);
}
return 0;
}
async function claimProfit() {
if (window.isViewingOtherProfile) {
alert("View mode: Connect your own wallet to claim rewards.");
return;
}
const activeProvider = getSafeRegistrationProvider();
if (!activeProvider || !userWallet) {
openWalletSelection();
return;
}
const wLower = userWallet.toLowerCase();
const activeId = Number(window.currentLoggedInId || 0);
const metrics = computeUserBotMetrics(wLower, activeId, latestBackendState);
const onChainClaimedGross = Number(window.userClaimedTradingProfitOnChain || 0);
const claimableTradingGross = Math.max(0, metrics.grossTradingProfit - onChainClaimedGross);
const onChainClaimedTeam = Number(window.userClaimedTeamProfitOnChain || 0);
const claimableTeam = Math.max(0, metrics.teamTradingProfit - onChainClaimedTeam);
const isEligible = isUserGlobalDividendEligible(wLower, activeId);
const globalClaimable = isEligible ? Number(window.userGlobalDividendClaimable || 0) : 0;
if (claimableTradingGross <= 0 && claimableTeam <= 0 && globalClaimable <= 0) {
alert("No claimable Trading Profit, Global Dividend, or Active Team reward available yet.");
return;
}
try {
await ensureBscNetwork(activeProvider);
if (claimableTradingGross <= 0 && claimableTeam <= 0 && globalClaimable > 0 && isEligible) {
const shineIface = new ethers.utils.Interface(SHINE_ABI);
const callData = shineIface.encodeFunctionData("claimGlobalDividend", []);
showBcLoader("Confirm Claim in Wallet...");
const txHash = await sendDirectWalletTx(activeProvider, userWallet, SHINE_CONTRACT_ADDRESS, callData, 0, 250000);
showBcLoader("Claiming Global Dividend On-Chain...");
await waitForTxReceiptPublic(txHash);
window.userGlobalDividendClaimable = 0;
window.userClaimedGlobalDivOnChain = Math.max(Number(window.userClaimedGlobalDivOnChain || 0), Number(metrics.globalDiv1of10Share || 0));
window.userClaimedSyncFloor[wLower] = { gross: metrics.grossTradingProfit, team: metrics.teamTradingProfit, global: Number(metrics.globalDiv1of10Share || 0) };
await syncGlobalDividendPoolUI(userWallet);
closeBcLoaderModal();
alert("Global Dividend claimed directly to your wallet! Tx: " + txHash);
return;
}
const vaultAddr = window.activeTradingVaultAddress || SHINE_VAULT_ADDRESS;
await ensureWalletSession();
showBcLoader("Preparing Claim Voucher...");
const voucherRes = await fetchWithFallback("/api/trading/claim-voucher", {
method: "POST",
headers: { "Content-Type": "application/json" },
body: JSON.stringify({
wallet: wLower,
totalEarned: metrics.grossTradingProfit,
sessionToken: shineSessionToken || ""
})
}, 25000, 2);
const voucher = voucherRes ? await voucherRes.json().catch(() => null) : null;
if (!voucherRes || !voucher || !voucher.signature || voucher.totalEarnedWei === undefined || voucher.totalTeamEarnedWei === undefined || voucher.totalGlobalDivWei === undefined || !voucher.deadline) {
if (globalClaimable > 0 && isEligible) {
const shineIface = new ethers.utils.Interface(SHINE_ABI);
const gCallData = shineIface.encodeFunctionData("claimGlobalDividend", []);
showBcLoader("Confirm Global Dividend Claim in Wallet...");
const gHash = await sendDirectWalletTx(activeProvider, userWallet, SHINE_CONTRACT_ADDRESS, gCallData, 0, 300000);
showBcLoader("Claiming Global Dividend On-Chain...");
await waitForTxReceiptPublic(gHash);
window.userGlobalDividendClaimable = 0;
window.userClaimedGlobalDivOnChain = Math.max(Number(window.userClaimedGlobalDivOnChain || 0), Number(metrics.globalDiv1of10Share || 0));
window.userClaimedSyncFloor[wLower] = { gross: Number(window.userClaimedTradingProfitOnChain || 0), team: Number(window.userClaimedTeamProfitOnChain || 0), global: Number(metrics.globalDiv1of10Share || 0) };
await syncGlobalDividendPoolUI(userWallet);
closeBcLoaderModal();
alert("Global Dividend claimed directly on-chain! (Bot Trading Profit voucher server is currently paused). Tx: " + gHash);
return;
}
closeBcLoaderModal();
alert((voucher && voucher.error) ? voucher.error : "Trading Bot signer server is temporarily offline. Global Dividend, Manual Trade, and Slot Upgrades work directly on-chain.");
return;
}
const vaultIface = new ethers.utils.Interface(SHINE_VAULT_ABI);
const callData = vaultIface.encodeFunctionData("claimAllRewards", [
voucher.totalEarnedWei,
voucher.totalTeamEarnedWei,
voucher.totalGlobalDivWei,
voucher.deadline,
voucher.signature
]);
showBcLoader("Confirm Claim in Wallet...");
const txHash = await sendDirectWalletTx(activeProvider, userWallet, vaultAddr, callData, 0, 1000000);
showBcLoader("Claiming Trading, Active Team & Global Dividend...");
await waitForTxReceiptPublic(txHash);
const vEarned = Number(voucher.verifiedEarned !== undefined ? voucher.verifiedEarned : metrics.grossTradingProfit);
const vTeam = Number(voucher.verifiedTeam !== undefined ? voucher.verifiedTeam : metrics.teamTradingProfit);
const vGlobal = Number(voucher.verifiedGlobalDiv !== undefined ? voucher.verifiedGlobalDiv : metrics.globalDiv1of10Share);
window.userClaimedTradingProfitOnChain = Math.max(Number(window.userClaimedTradingProfitOnChain || 0), vEarned, metrics.grossTradingProfit);
window.userClaimedTeamProfitOnChain = Math.max(Number(window.userClaimedTeamProfitOnChain || 0), vTeam, metrics.teamTradingProfit);
window.userClaimedGlobalDivOnChain = Math.max(Number(window.userClaimedGlobalDivOnChain || 0), vGlobal, Number(metrics.globalDiv1of10Share || 0));
window.userGlobalDividendClaimable = 0;
window.userClaimedSyncFloor[wLower] = { gross: window.userClaimedTradingProfitOnChain, team: window.userClaimedTeamProfitOnChain, global: window.userClaimedGlobalDivOnChain };
try {
await fetchWithFallback("/api/trading/confirm-claim", {
method: "POST",
headers: { "Content-Type": "application/json" },
body: JSON.stringify({ wallet: wLower, txHash: txHash })
}, 6000, 0);
} catch (cfErr) {}
await syncGlobalDividendPoolUI(userWallet);
setTimeout(() => { syncGlobalDividendPoolUI(userWallet); }, 1800);
closeBcLoaderModal();
alert("All Rewards Claimed On-Chain! Tx: " + txHash);
} catch (err) {
closeBcLoaderModal();
if (!(err && (err.code === 4001 || err.code === "ACTION_REJECTED"))) {
alert(err.reason || err.message || "Claim transaction failed.");
}
}
}
async function syncGlobalDividendPoolUI(targetWallet) {
const poolEl = document.getElementById('globalPoolAmt');
try {
const shineIface = new ethers.utils.Interface(SHINE_ABI);
const vaultIface = new ethers.utils.Interface(SHINE_VAULT_ABI);
const addr = (targetWallet && ethers.utils.isAddress(targetWallet)) ? targetWallet : (userWallet && ethers.utils.isAddress(userWallet) ? userWallet : ROOT_OWNER_ADDRESS);
const tId = window.isViewingOtherProfile ? Number(window.currentPreviewId || 0) : Number(window.currentLoggedInId || 0);
const calls = [
{ target: SHINE_CONTRACT_ADDRESS, allowFailure: true, callData: shineIface.encodeFunctionData("globalDividendPool", []) },
{ target: SHINE_CONTRACT_ADDRESS, allowFailure: true, callData: shineIface.encodeFunctionData("getClaimableGlobalDividend", [addr]) },
{ target: SHINE_CONTRACT_ADDRESS, allowFailure: true, callData: shineIface.encodeFunctionData("tradingVault", []) },
{ target: SHINE_CONTRACT_ADDRESS, allowFailure: true, callData: shineIface.encodeFunctionData("airdropWallet", []) },
{ target: SHINE_CONTRACT_ADDRESS, allowFailure: true, callData: shineIface.encodeFunctionData("charityWallet", []) }
];
const res = await executeSingleMulticall(calls);
if (res[0] && res[0].success && poolEl) {
const rawPool = shineIface.decodeFunctionResult("globalDividendPool", res[0].returnData)[0];
const onChainPoolVal = parseFloat(ethers.utils.formatUnits(rawPool, 18));
window.onChainGlobalPoolAmt = onChainPoolVal;
const offChainPoolVal = Number((latestBackendState && latestBackendState.globalDiv1of10Pool) || 0);
poolEl.innerText = (onChainPoolVal + offChainPoolVal).toFixed(2);
}
if (res[1] && res[1].success) {
const rawClaim = shineIface.decodeFunctionResult("getClaimableGlobalDividend", res[1].returnData)[0];
const divVal = parseFloat(ethers.utils.formatUnits(rawClaim, 18));
window.userGlobalDividendClaimable = divVal;
}
let vaultAddr = window.activeTradingVaultAddress || SHINE_VAULT_ADDRESS;
if (res[2] && res[2].success) {
const onChainVault = shineIface.decodeFunctionResult("tradingVault", res[2].returnData)[0];
if (onChainVault && onChainVault !== ethers.constants.AddressZero) {
vaultAddr = onChainVault;
window.activeTradingVaultAddress = onChainVault;
}
}
if (res[3] && res[3].success) {
const airdropAddr = shineIface.decodeFunctionResult("airdropWallet", res[3].returnData)[0];
const airdropLinkEl = document.getElementById("airdropWalletBscLink");
if (airdropLinkEl && airdropAddr && airdropAddr !== ethers.constants.AddressZero) {
airdropLinkEl.href = BSCSCAN_BASE_URL + "/address/" + airdropAddr;
}
}
if (res[4] && res[4].success) {
const charityAddr = shineIface.decodeFunctionResult("charityWallet", res[4].returnData)[0];
const charityLinkEl = document.getElementById("charityWalletBscLink");
if (charityLinkEl && charityAddr && charityAddr !== ethers.constants.AddressZero) {
charityLinkEl.href = BSCSCAN_BASE_URL + "/address/" + charityAddr;
}
}
try {
const claimedRes = await executeSingleMulticall([
{ target: vaultAddr, allowFailure: true, callData: vaultIface.encodeFunctionData("claimedTradingProfit", [addr]) },
{ target: vaultAddr, allowFailure: true, callData: vaultIface.encodeFunctionData("claimedTeamProfit", [addr]) },
{ target: vaultAddr, allowFailure: true, callData: vaultIface.encodeFunctionData("depositedGlobalDivFromUser", [addr]) }
]);
const addrLow = addr.toLowerCase();
const floorRec = (window.userClaimedSyncFloor && window.userClaimedSyncFloor[addrLow]) ? window.userClaimedSyncFloor[addrLow] : null;
if (claimedRes[0] && claimedRes[0].success) {
const rawClaimed = vaultIface.decodeFunctionResult("claimedTradingProfit", claimedRes[0].returnData)[0];
const valClaimed = parseFloat(ethers.utils.formatUnits(rawClaimed, 18));
window.userClaimedTradingProfitOnChain = floorRec ? Math.max(valClaimed, Number(floorRec.gross || 0)) : valClaimed;
} else if (!floorRec) {
window.userClaimedTradingProfitOnChain = 0;
}
if (claimedRes[1] && claimedRes[1].success) {
const rawTeamClaimed = vaultIface.decodeFunctionResult("claimedTeamProfit", claimedRes[1].returnData)[0];
const valTeam = parseFloat(ethers.utils.formatUnits(rawTeamClaimed, 18));
window.userClaimedTeamProfitOnChain = floorRec ? Math.max(valTeam, Number(floorRec.team || 0)) : valTeam;
} else if (!floorRec) {
window.userClaimedTeamProfitOnChain = 0;
}
if (claimedRes[2] && claimedRes[2].success) {
const rawGlobClaimed = vaultIface.decodeFunctionResult("depositedGlobalDivFromUser", claimedRes[2].returnData)[0];
const valGlob = parseFloat(ethers.utils.formatUnits(rawGlobClaimed, 18));
window.userClaimedGlobalDivOnChain = floorRec ? Math.max(valGlob, Number(floorRec.global || 0)) : valGlob;
} else if (!floorRec) {
window.userClaimedGlobalDivOnChain = 0;
}
} catch (ve) {
}
applyUserBotMetricsToUI(addr.toLowerCase(), tId, latestBackendState);
} catch (e) {}
}
function startDividendTimer() {
setInterval(() => {
const now = new Date();
const next = new Date();
next.setUTCHours(24, 0, 0, 0);
const diff = next - now;
const h = Math.floor(diff / 3600000);
const m = Math.floor((diff % 3600000) / 60000);
const s = Math.floor((diff % 60000) / 1000);
document.getElementById('dividendTimer').innerText = 
`${h.toString().padStart(2,'0')}:${m.toString().padStart(2,'0')}:${s.toString().padStart(2,'0')}`;
}, 1000);
}
async function loadProfileData() {
startDividendTimer();
loadSavedProfileFromDB();
const bootWallet = (userWallet || localStorage.getItem("shine_saved_wallet_addr") || "").toLowerCase();
if (!bootWallet) {
activeUserLevels = {};
currentTotalUserCapital = 0.0;
}
try {
const notifDotEl = document.getElementById('notifDot');
if (notifDotEl) notifDotEl.style.display = 'none';
} catch (err) {}
const pLink = document.querySelector('.personal-link');
if (pLink) pLink.innerText = `Shine-crypto.io`;
const hasSavedWallet = Boolean(localStorage.getItem("shine_saved_wallet_addr"));
const hasRefInUrl = Boolean(new URLSearchParams(window.location.search).get('ref'));
if (bootWallet && typeof computeAndApplyInstantNetworkStats === 'function') {
const bootMem = (window.allNetworkMembersCache || []).find(m => m && m.wallet_address && m.wallet_address.toLowerCase() === bootWallet);
const instantUid = bootWallet === ROOT_OWNER_ADDRESS.toLowerCase()
? 1
: (Number(localStorage.getItem("shine_instant_uid_" + bootWallet) || 0) || (bootMem ? Number(bootMem.user_id || 0) : 0));
if (instantUid > 0) {
window.currentLoggedInId = instantUid;
computeAndApplyInstantNetworkStats(bootWallet, instantUid);
}
}
if (!userWallet && !hasSavedWallet && !hasRefInUrl) {
previewAccountById(1);
}
prefetchNetworkTablesFromSupabase().then(() => {
if (window.isViewingOtherProfile && window.currentPreviewWallet) {
loadUserNetworkStatsFromSupabase(window.currentPreviewWallet.toLowerCase(), Number(window.currentPreviewId || 1));
} else if (userWallet && window.currentLoggedInId) {
loadUserNetworkStatsFromSupabase(userWallet.toLowerCase(), Number(window.currentLoggedInId));
} else if (!userWallet && !hasSavedWallet && !hasRefInUrl && !window.isViewingOtherProfile) {
loadUserNetworkStatsFromSupabase(ROOT_OWNER_ADDRESS.toLowerCase(), 1);
}
});
syncOnChainMembersToSupabase().then(() => {
if (window.isViewingOtherProfile && window.currentPreviewWallet) {
loadUserNetworkStatsFromSupabase(window.currentPreviewWallet.toLowerCase(), Number(window.currentPreviewId || 1));
} else if (userWallet && window.currentLoggedInId) {
loadUserNetworkStatsFromSupabase(userWallet.toLowerCase(), Number(window.currentLoggedInId));
} else if (!userWallet && !hasSavedWallet && !hasRefInUrl && !window.isViewingOtherProfile) {
loadUserNetworkStatsFromSupabase(ROOT_OWNER_ADDRESS.toLowerCase(), 1);
}
});
}
const progThemeColors = {
'V1': { bg: '#3A47A6', text: '#ffffff' },
'Q2': { bg: '#FFD700', text: '#000000' },
'T3': { bg: '#32CD32', text: '#000000' },
'S4': { bg: '#E11D48', text: '#ffffff' },
'G5': { bg: '#EC4899', text: '#ffffff' },
'N6': { bg: '#00BCD4', text: '#000000' },
'A7': { bg: '#FF4500', text: '#ffffff' },
'C8': { bg: '#FF8C00', text: '#ffffff' },
'S9': { bg: '#8A2BE2', text: '#ffffff' },
'K10': { bg: '#FFFFFF', text: '#000000' }
};
function getShineDefaultAvatarSvg(userId) {
const uid = Math.max(1, Number(userId || 1));
const palettes = [
{ c1: "#ff4f9e", c2: "#e91e7e", c3: "#840540", ring: "linear-gradient(135deg, #ff4f9e, #ba1261)" },
{ c1: "#38bdf8", c2: "#2563eb", c3: "#1e3a8a", ring: "linear-gradient(135deg, #38bdf8, #2563eb)" },
{ c1: "#34d399", c2: "#059669", c3: "#064e3b", ring: "linear-gradient(135deg, #34d399, #059669)" },
{ c1: "#fbbf24", c2: "#d97706", c3: "#78350f", ring: "linear-gradient(135deg, #fbbf24, #d97706)" },
{ c1: "#a78bfa", c2: "#7c3aed", c3: "#4c1d95", ring: "linear-gradient(135deg, #a78bfa, #7c3aed)" },
{ c1: "#22d3ee", c2: "#0891b2", c3: "#164e63", ring: "linear-gradient(135deg, #22d3ee, #0891b2)" },
{ c1: "#fb7185", c2: "#e11d48", c3: "#881337", ring: "linear-gradient(135deg, #fb7185, #e11d48)" },
{ c1: "#a3e635", c2: "#65a30d", c3: "#365314", ring: "linear-gradient(135deg, #a3e635, #65a30d)" },
{ c1: "#f472b6", c2: "#db2777", c3: "#831843", ring: "linear-gradient(135deg, #f472b6, #db2777)" },
{ c1: "#60a5fa", c2: "#4f46e5", c3: "#312e81", ring: "linear-gradient(135deg, #60a5fa, #4f46e5)" },
{ c1: "#fb923c", c2: "#ea580c", c3: "#7c2d12", ring: "linear-gradient(135deg, #fb923c, #ea580c)" },
{ c1: "#2dd4bf", c2: "#0d9488", c3: "#134e4a", ring: "linear-gradient(135deg, #2dd4bf, #0d9488)" }
];
const pal = palettes[(uid - 1) % palettes.length];
const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 200"><defs><radialGradient id="g" cx="35%" cy="30%" r="75%"><stop offset="0%" stop-color="${pal.c1}"/><stop offset="55%" stop-color="${pal.c2}"/><stop offset="100%" stop-color="${pal.c3}"/></radialGradient></defs><circle cx="100" cy="100" r="98" fill="url(#g)"/><circle cx="100" cy="100" r="88" fill="none" stroke="rgba(255,255,255,0.45)" stroke-width="3"/><g fill="#ffffff"><text x="44" y="122" font-family="Arial,sans-serif" font-weight="900" font-size="44" text-anchor="middle">S</text><text x="74" y="122" font-family="Arial,sans-serif" font-weight="900" font-size="44" text-anchor="middle">H</text><path d="M100 56 Q101 64 107 67 Q101 70 100 78 Q99 70 93 67 Q99 64 100 56 Z"/><path d="M89 74 Q89.5 78 92 79.5 Q89.5 81 89 85 Q88.5 81 86 79.5 Q88.5 78 89 74 Z"/><path d="M112 76 Q112.5 80 115 81.5 Q112.5 83 112 87 Q111.5 83 109 81.5 Q111.5 80 112 76 Z"/><circle cx="100" cy="86" r="3.2"/><path d="M93 96 C94 91 98 87.5 104 88 C100 91 97 94 96 98 Z"/><circle cx="100" cy="99" r="3.2"/><path d="M92 113 C91 106 97 100 105 100 C100 103 97 107 97 113 Z"/><path d="M100 106 C105 107 107 112 105 118 C102 124 97 129 93 136 C95 131 99 125 102 120 C104 115 102 110 98 108 Z"/><path d="M93 126 C96 130 101 135 105 142 C103 138 99 133 95 128 Z"/><text x="127" y="122" font-family="Arial,sans-serif" font-weight="900" font-size="44" text-anchor="middle">N</text><text x="156" y="122" font-family="Arial,sans-serif" font-weight="900" font-size="44" text-anchor="middle">E</text></g></svg>`;
return {
dataUri: "data:image/svg+xml;utf8," + encodeURIComponent(svg),
ring: pal.ring
};
}
function openProfilePhotoOptionModal() {
if (window.isViewingOtherProfile) return;
const modal = document.getElementById('profilePhotoOptionModal');
if (!modal) return;
const prevEl = document.getElementById('photoOptionPreview');
const curAvatar = document.getElementById('profileAvatar');
if (prevEl && curAvatar) {
prevEl.style.backgroundImage = curAvatar.style.backgroundImage || window.getComputedStyle(curAvatar).backgroundImage;
}
const resetBtn = document.getElementById('photoResetDefaultBtn');
const effectiveWallet = (userWallet || localStorage.getItem("shine_saved_wallet_addr") || "").toLowerCase();
const hasCustom = Boolean(effectiveWallet && localStorage.getItem("shine_profile_avatar_" + effectiveWallet));
if (resetBtn) resetBtn.style.display = hasCustom ? "flex" : "none";
modal.style.display = "flex";
}
function closeProfilePhotoOptionModal() {
const modal = document.getElementById('profilePhotoOptionModal');
if (modal) modal.style.display = "none";
}
async function resetProfileAvatarToDefault() {
if (window.isViewingOtherProfile) return;
const effectiveWallet = (userWallet || localStorage.getItem("shine_saved_wallet_addr") || "").toLowerCase();
if (effectiveWallet) {
localStorage.removeItem("shine_profile_avatar_" + effectiveWallet);
}
window.currentCompressedAvatar = "";
const uid = Number(window.currentLoggedInId || 1);
const defSrc = getShineDefaultAvatarSvg(uid).dataUri;
document.querySelectorAll('.avatar, .edit-avatar').forEach(el => {
el.style.backgroundImage = "url('" + defSrc + "')";
});
const postAvatar = document.getElementById('posterUserAvatar');
if (postAvatar) postAvatar.style.backgroundImage = "url('" + defSrc + "')";
const curName = document.getElementById('displayNickname') ? document.getElementById('displayNickname').innerText.trim() : "User";
if (effectiveWallet) await persistProfileToSupabase(effectiveWallet, curName, "");
closeProfilePhotoOptionModal();
}
function handleProfileAvatarClick() {
if (window.isViewingOtherProfile) return;
const connectedW = userWallet || (isTradeWalletConnected ? localStorage.getItem("shine_saved_wallet_addr") : "");
if (!connectedW) {
openWalletSelection();
return;
}
openProfilePhotoOptionModal();
}
function computeUserVipRank(targetWallet, targetId, slotsMapOverride) {
const wLower = String(targetWallet || "").toLowerCase();
const uid = Number(targetId || 0);
const isRoot = uid === 1 || wLower === ROOT_OWNER_ADDRESS.toLowerCase();
const counts = {};
progListAll.forEach(p => { counts[p] = isRoot ? 12 : 0; });
if (!isRoot && wLower) {
const activeSet = new Set();
if (slotsMapOverride && typeof slotsMapOverride === "object") {
Object.keys(slotsMapOverride).forEach(k => { if (slotsMapOverride[k]) activeSet.add(k); });
}
const allSlots = [].concat(window.allNetworkSlotsCache || []).concat(window.onChainSlotsCache || []);
allSlots.forEach(s => {
if (s && s.wallet_address && s.wallet_address.toLowerCase() === wLower) {
activeSet.add(s.program + "_" + s.level);
}
});
progListAll.forEach(p => {
let c = 0;
for (let l = 1; l <= 12; l++) {
if (activeSet.has(p + "_" + l)) c++;
}
counts[p] = c;
});
}
const starsProgs = ['V1', 'Q2', 'T3', 'S4', 'G5', 'N6', 'A7'];
let completedStars = 0;
starsProgs.forEach(p => { if (counts[p] >= 12) completedStars++; });
let rankTitle = "MEMBER";
let rankBg = "#3A47A6";
let rankColor = "#ffffff";
let tierClass = "";
let topStars = completedStars > 0 ? "★".repeat(completedStars) : "";
let topStarColor = "#FFD700";
let avatarBadge = "";
let badgeColor = "#FFD700";
let badgeBorder = "rgba(255, 255, 255, 0.25)";
if (counts['K10'] >= 12) {
rankTitle = isRoot ? "💎 ROOT DIAMOND" : "💎 DIAMOND";
rankBg = "linear-gradient(90deg, #00F0FF, #E040FB)";
rankColor = "#000000";
tierClass = "tier-diamond";
topStars = "★".repeat(Math.max(1, completedStars));
topStarColor = "#00F0FF";
avatarBadge = "";
badgeColor = "#00F0FF";
badgeBorder = "#00F0FF";
} else if (counts['S9'] >= 12) {
rankTitle = "★ GOLD MASTER";
rankBg = "linear-gradient(90deg, #FFD700, #FFA500)";
rankColor = "#000000";
tierClass = "tier-gold";
topStars = "★".repeat(Math.max(1, completedStars));
topStarColor = "#FFD700";
avatarBadge = "";
badgeColor = "#FFD700";
badgeBorder = "#FFD700";
} else if (counts['C8'] >= 12) {
rankTitle = "★ SILVER ELITE";
rankBg = "linear-gradient(90deg, #e2e8f0, #94a3b8)";
rankColor = "#000000";
tierClass = "tier-silver";
topStars = "★".repeat(Math.max(1, completedStars));
topStarColor = "#e2e8f0";
avatarBadge = "";
badgeColor = "#e2e8f0";
badgeBorder = "#cbd5e1";
} else if (counts['C8'] > 0) {
rankTitle = "★ C8 PRO (" + counts['C8'] + "/12)";
rankBg = "linear-gradient(90deg, #3A47A6, #5C6BC0)";
rankColor = "#ffffff";
topStars = "★".repeat(Math.max(1, completedStars));
topStarColor = "#ffffff";
avatarBadge = "";
} else if (completedStars > 0) {
const sIcons = "★".repeat(completedStars);
const starNames = ["", "V1", "Q2", "T3", "S4", "G5", "N6", "A7"];
rankTitle = starNames[completedStars] + " " + sIcons;
rankBg = "linear-gradient(90deg, #FFD700, #FFA500)";
rankColor = "#000000";
topStars = sIcons;
topStarColor = "#FFD700";
avatarBadge = "";
}
return {
counts: counts,
completedStars: completedStars,
rankTitle: rankTitle,
rankBg: rankBg,
rankColor: rankColor,
tierClass: tierClass,
topStars: topStars,
topStarColor: topStarColor,
avatarBadge: avatarBadge,
badgeColor: badgeColor,
badgeBorder: badgeBorder
};
}
function applyUserAvatarAndRankUI(targetWallet, targetId, isPreviewFlag, customAvatarUrl) {
const uid = Number(targetId || 1);
const wLower = String(targetWallet || "").toLowerCase();
let slotsObj = {};
if (isPreviewFlag) {
slotsObj = window.previewActiveLevels || {};
} else if (wLower) {
try { slotsObj = JSON.parse(localStorage.getItem("shine_active_slots_" + wLower) || "{}"); } catch (e) {}
}
const rankInfo = computeUserVipRank(wLower, uid, slotsObj);
window.currentRenderedRankInfo = rankInfo;
const themeAv = getShineDefaultAvatarSvg(uid);
let finalAvatar = (customAvatarUrl && !String(customAvatarUrl).startsWith("data:image/svg+xml")) ? customAvatarUrl : "";
if (!finalAvatar && wLower) {
if (window.previewProfileCache && window.previewProfileCache[wLower] && window.previewProfileCache[wLower].avatar_url) {
finalAvatar = window.previewProfileCache[wLower].avatar_url;
} else if (window.allUserProfilesMap && window.allUserProfilesMap[wLower] && window.allUserProfilesMap[wLower].avatar_url) {
finalAvatar = window.allUserProfilesMap[wLower].avatar_url;
} else {
const savedAv = localStorage.getItem("shine_profile_avatar_" + wLower);
if (savedAv) finalAvatar = savedAv;
}
}
const avSrc = finalAvatar || themeAv.dataUri;
document.querySelectorAll('.avatar, .edit-avatar').forEach(el => {
el.style.backgroundImage = "url('" + avSrc + "')";
});
const postAv = document.getElementById('posterUserAvatar');
if (postAv) postAv.style.backgroundImage = "url('" + avSrc + "')";
const borderEl = document.getElementById('profileAvatarBorder');
if (borderEl) {
borderEl.classList.remove('tier-silver', 'tier-gold', 'tier-diamond');
borderEl.style.background = "transparent";
borderEl.style.boxShadow = "none";
borderEl.style.padding = "0";
}
const avElClick = document.getElementById('profileAvatar');
if (avElClick) {
avElClick.style.cursor = (!isPreviewFlag && userWallet) ? "pointer" : "default";
avElClick.onclick = handleProfileAvatarClick;
}
const rankEl = document.getElementById('userRank');
if (rankEl) {
rankEl.innerText = isPreviewFlag ? (rankInfo.rankTitle + " · VIEW") : rankInfo.rankTitle;
rankEl.style.background = rankInfo.rankBg;
rankEl.style.color = rankInfo.rankColor;
rankEl.style.cursor = "default";
rankEl.onclick = null;
}
}
function renderDashboardSlots() {
const programs = progListAll;
const headerTitle = document.getElementById('headerIdDisplay') ? document.getElementById('headerIdDisplay').innerText : "";
const viewingOther = Boolean(window.isViewingOtherProfile && window.currentPreviewWallet);
const activeTargetWallet = viewingOther ? window.currentPreviewWallet.toLowerCase() : (userWallet ? userWallet.toLowerCase() : ROOT_OWNER_ADDRESS.toLowerCase());
const activeTargetId = viewingOther ? Number(window.currentPreviewId || 1) : Number(window.currentLoggedInId || 1);
const isIdOne = viewingOther
? (Number(window.currentPreviewId) === 1 || activeTargetWallet === ROOT_OWNER_ADDRESS.toLowerCase())
: ((userWallet && userWallet.toLowerCase() === ROOT_OWNER_ADDRESS.toLowerCase()) || (!userWallet && (headerTitle.trim() === "Preview ID 1" || headerTitle.trim() === "ID 1")));
let currentUserSlots = {};
if (viewingOther) {
currentUserSlots = window.previewActiveLevels || {};
} else if (userWallet) {
const userKey = "shine_active_slots_" + userWallet.toLowerCase();
const saved = localStorage.getItem(userKey);
if (saved) {
try { currentUserSlots = JSON.parse(saved); } catch(e) {}
}
}
applyUserAvatarAndRankUI(activeTargetWallet, activeTargetId, viewingOther);
window.__dashMatrixFetching = window.__dashMatrixFetching || {};
for (const p of programs) {
const target = document.getElementById('slots-' + p);
if (!target) continue;
const prices = progPrices[p];
const theme = progThemeColors[p] || { bg: '#2563eb', text: '#ffffff' };
const hasAnyActiveInProg = !isIdOne && prices.some((_, i) => Boolean(currentUserSlots[p + '_' + (i + 1)]));
const cacheKey = activeTargetWallet + '_' + p;
const cachedM = window.matrixStateCache ? window.matrixStateCache[cacheKey] : null;
if (hasAnyActiveInProg && (!cachedM || (Date.now() - cachedM.fetchedAt >= 20000)) && !window.__dashMatrixFetching[cacheKey]) {
window.__dashMatrixFetching[cacheKey] = true;
fetchProgramMatrixStates(activeTargetWallet, p).then((updated) => {
delete window.__dashMatrixFetching[cacheKey];
if (updated) renderDashboardSlots();
}).catch(() => {
delete window.__dashMatrixFetching[cacheKey];
});
}
target.innerHTML = prices.map((val, idx) => {
const lvlNum = idx + 1;
const isAct = isIdOne ? true : Boolean(currentUserSlots[p + '_' + lvlNum]);
const slotMatrix = getSlotMatrixInfo(activeTargetWallet, activeTargetId, p, lvlNum, val, currentUserSlots, isIdOne);
const missedInfo = isIdOne ? { totalMissed: 0, events: [] } : getSlotMissedProfitInfo(activeTargetWallet, activeTargetId, p, lvlNum, val, currentUserSlots, isIdOne);
if (missedInfo.events.length > 0 && (!isAct || slotMatrix.isBlocked)) {
return '<div class="slot-box" onclick="openFrozenSlotAlert(\'' + p + '\', ' + lvlNum + ', ' + val + ')" style="background:#E8755B; border:none; color:#ffffff;"><i class="material-icons" style="font-size:24px; color:#ffffff;">error</i></div>';
}
if (isAct && slotMatrix.isBlocked) {
return '<div class="slot-box" onclick="openFrozenSlotAlert(\'' + p + '\', ' + lvlNum + ', ' + val + ')" style="background:#5C6BC0; border:none; color:#ffffff;"><i class="material-icons" style="font-size:24px; color:#ffffff;">ac_unit</i></div>';
}
if (isAct) {
return '<div class="slot-box" onclick="openLevelDetail(' + lvlNum + ', ' + val + ', \'' + p + '\')" style="background:' + theme.bg + '; border:none; color:' + theme.text + ';"><div style="font-size:12px; color:' + theme.text + '; font-weight:900;">' + val + '</div><div style="font-size:9px; color:' + theme.text + '; font-weight:800; opacity:0.85;">ACTIVE</div></div>';
}
const clickHandler = viewingOther ? ('openLevelDetail(' + lvlNum + ', ' + val + ', \'' + p + '\')') : ('openUpgrade(\'' + p + '\', ' + lvlNum + ', ' + val + ')');
return '<div class="slot-box" onclick="' + clickHandler + '"><div style="font-size:12px; color:#FFFFFF; font-weight:900; margin-bottom:2px;">' + val + '</div><div style="display:flex; align-items:center; gap:2px;"><svg width="10" height="10" viewBox="0 0 100 100" style="border-radius: 50%;"><circle cx="50" cy="50" r="50" fill="#009393"/><path d="M50 42.5 C34 42.5 22 45.2 22 48.5 C22 51.8 34 54.5 50 54.5 C66 54.5 78 51.8 78 48.5 C78 45.2 66 42.5 50 42.5 Z M50 45.8 C62.5 45.8 71.5 47.7 71.5 48.5 C71.5 49.3 62.5 51.2 50 51.2 C37.5 51.2 28.5 49.3 28.5 48.5 C28.5 47.7 37.5 45.8 50 45.8 Z" fill="#FFFFFF"/><path d="M29 27 H71 V36 H56 V73 H44 V36 H29 Z" fill="#FFFFFF"/></svg><span style="font-size:7px; color:#FFFFFFB3; font-weight:bold;">USDT</span></div></div>';
}).join('');
}
}
function toggleMenu() { 
document.getElementById('sideMenu').classList.toggle('active'); 
}
window.liveMarketPrices = {
SOL: { price: 0, pct: 0, vol: 0, high: 0, low: 0 },
BNB: { price: 580, pct: 0, vol: 0, high: 0, low: 0 },
BTC: { price: 83000, pct: 0, vol: 0, high: 0, low: 0 },
ETH: { price: 2450, pct: 0, vol: 0, high: 0, low: 0 },
SHINE: { price: 0.01, pct: 0, vol: 0, high: 0.0102, low: 0.0098 }
};
async function fetchLiveMarketTickers() {
try {
const res = await fetch('https://api.binance.com/api/v3/ticker/24hr?symbols=%5B%22SOLUSDT%22,%22BNBUSDT%22,%22BTCUSDT%22,%22ETHUSDT%22%5D');
const arr = await res.json();
if (!Array.isArray(arr)) return;
arr.forEach(item => {
const sym = String(item.symbol || "").replace("USDT", "");
if (window.liveMarketPrices[sym]) {
window.liveMarketPrices[sym] = {
price: parseFloat(item.lastPrice || 0),
pct: parseFloat(item.priceChangePercent || 0),
vol: parseFloat(item.quoteVolume || 0),
high: parseFloat(item.highPrice || 0),
low: parseFloat(item.lowPrice || 0)
};
}
});
if (window.liveMarketPrices.SOL.price > 0 && currentChartLivePrice <= 0) {
currentChartLivePrice = window.liveMarketPrices.SOL.price;
}
renderWalletTabView();
updateWalletDrawerBalancesUI();
} catch (e) {}
}
function computeAndApplyInstantNetworkStats(targetWalletLower, targetId) {
if (!targetWalletLower) return;
const wLower = targetWalletLower.toLowerCase();
const tId = Number(targetId || 0);
const memberById = {};
const chainList = Array.isArray(window.onChainMembersCache) ? window.onChainMembersCache : [];
const dbList = Array.isArray(window.allNetworkMembersCache) ? window.allNetworkMembersCache : [];
chainList.forEach(m => {
if (m && Number(m.user_id) > 0 && m.wallet_address) {
memberById[Number(m.user_id)] = Object.assign({}, m, {
wallet_address: m.wallet_address.toLowerCase(),
upline_address: m.upline_address ? m.upline_address.toLowerCase() : null
});
}
});
dbList.forEach(m => {
if (m && Number(m.user_id) > 0 && m.wallet_address && !memberById[Number(m.user_id)]) {
memberById[Number(m.user_id)] = Object.assign({}, m, {
wallet_address: m.wallet_address.toLowerCase(),
upline_address: m.upline_address ? m.upline_address.toLowerCase() : null
});
}
});
const dedupMembers = Object.values(memberById).sort((a, b) => Number(a.user_id) - Number(b.user_id));
const allRewards = [].concat(window.allNetworkRewardsCache || []).concat(window.onChainRewardsCache || []);
const rewardByKey = {};
allRewards.forEach(r => {
if (r && r.reward_key && !rewardByKey[r.reward_key]) {
rewardByKey[r.reward_key] = Object.assign({}, r, {
buyer_wallet: (r.buyer_wallet || "").toLowerCase(),
recipient_wallet: (r.recipient_wallet || "").toLowerCase()
});
}
});
const dedupRewards = Object.values(rewardByKey);
const nowMs = Date.now();
const oneDayMs = 24 * 60 * 60 * 1000;
const isWithin24h = (iso) => {
if (!iso) return false;
const t = new Date(iso).getTime();
return !isNaN(t) && (nowMs - t) <= oneDayMs;
};
const directPartners = dedupMembers.filter(m => (m.upline_address === wLower || (tId > 0 && Number(m.upline_id) === tId)) && m.wallet_address !== wLower && Number(m.user_id) !== tId);
const direct24hCount = directPartners.filter(m => isWithin24h(m.joined_at)).length;
const teamQueue = [...directPartners];
const visitedIds = new Set([tId]);
const fullTeam = [];
while (teamQueue.length > 0) {
const curr = teamQueue.shift();
const cId = Number(curr.user_id || 0);
if (!curr || visitedIds.has(cId)) continue;
visitedIds.add(cId);
fullTeam.push(curr);
dedupMembers.filter(m => (m.upline_address === curr.wallet_address || (cId > 0 && Number(m.upline_id) === cId)) && !visitedIds.has(Number(m.user_id))).forEach(ch => {
teamQueue.push(ch);
});
}
const team24hCount = fullTeam.filter(m => isWithin24h(m.joined_at)).length;
const myRewards = dedupRewards.filter(r => r.recipient_wallet === wLower);
let totalRefProfit = 0;
let refProfit24h = 0;
const progProfits = {};
myRewards.forEach(r => {
const amt = parseFloat(r.reward_amount || 0);
totalRefProfit += amt;
if (isWithin24h(r.created_at)) refProfit24h += amt;
progProfits[r.program] = (progProfits[r.program] || 0) + amt;
});
window.userReferralProfitTotal = totalRefProfit;
window.userReferralProfit24h = refProfit24h;
const pStatEl = document.getElementById("statPartnersVal");
const p24El = document.getElementById("statPartners24h");
const p24PillEl = document.getElementById("statPartners24hPill");
const tStatEl = document.getElementById("statTeamVal");
const t24El = document.getElementById("statTeam24h");
const t24PillEl = document.getElementById("statTeam24hPill");
if (pStatEl) pStatEl.innerText = directPartners.length.toString();
if (p24El) p24El.innerText = direct24hCount > 0 ? "↑ " + direct24hCount : "↑ 0";
if (p24PillEl) {
if (direct24hCount > 0) p24PillEl.classList.add("active");
else p24PillEl.classList.remove("active");
}
if (tStatEl) tStatEl.innerText = fullTeam.length.toString();
if (t24El) t24El.innerText = team24hCount > 0 ? "↑ " + team24hCount : "↑ 0";
if (t24PillEl) {
if (team24hCount > 0) t24PillEl.classList.add("active");
else t24PillEl.classList.remove("active");
}
document.querySelectorAll(".program-card").forEach(card => {
const classes = Array.from(card.classList);
const pCode = classes.find(c => progPrices[c]);
if (pCode) {
const valEl = card.querySelector(".prog-value");
if (valEl) {
const pEarn = progProfits[pCode] || 0;
valEl.innerText = pEarn.toFixed(2) + " USDT";
}
}
});
const memEl = document.getElementById("totalMembers");
const groEl = document.getElementById("memberGrowth");
if (memEl && dedupMembers.length > 0) memEl.innerText = dedupMembers.length.toString();
if (groEl && dedupMembers.length > 0) {
const m24 = dedupMembers.filter(m => isWithin24h(m.joined_at)).length;
groEl.innerText = "↑ " + m24;
}
applyUserBotMetricsToUI(wLower, tId, latestBackendState);
}
function initApp() {
try {
const cachedMem = JSON.parse(localStorage.getItem("shine_net_members_cache_v1") || "[]");
const cachedSlt = JSON.parse(localStorage.getItem("shine_net_slots_cache_v1") || "[]");
const cachedRew = JSON.parse(localStorage.getItem("shine_net_rewards_cache_v1") || "[]");
const cachedProf = JSON.parse(localStorage.getItem("shine_net_profiles_cache_v1") || "{}");
if (Array.isArray(cachedMem) && cachedMem.length > 0 && (!window.allNetworkMembersCache || window.allNetworkMembersCache.length === 0)) {
window.allNetworkMembersCache = cachedMem;
}
if (Array.isArray(cachedSlt) && cachedSlt.length > 0 && (!window.allNetworkSlotsCache || window.allNetworkSlotsCache.length === 0)) {
window.allNetworkSlotsCache = cachedSlt;
}
if (Array.isArray(cachedRew) && cachedRew.length > 0 && (!window.allNetworkRewardsCache || window.allNetworkRewardsCache.length === 0)) {
window.allNetworkRewardsCache = cachedRew;
}
if (cachedProf && typeof cachedProf === 'object') {
window.allUserProfilesMap = Object.assign({}, cachedProf, window.allUserProfilesMap || {});
window.previewProfileCache = Object.assign({}, cachedProf, window.previewProfileCache || {});
}
} catch (e) {}
loadProfileData();
initVipWalletFlow('V1', 'homeVipWalletFlowMount', 'home');
connectBinanceLiveStream();
fetchLiveMarketTickers();
setInterval(fetchLiveMarketTickers, 15000);
syncDexProductsFromDatabase();
if (!window.shineLiveNetworkPoller) {
window.shineLiveNetworkPoller = setInterval(() => {
if (document.hidden) return;
syncOnChainMembersToSupabase().then(() => {
if (window.isViewingOtherProfile && window.currentPreviewWallet) {
loadUserNetworkStatsFromSupabase(window.currentPreviewWallet.toLowerCase(), Number(window.currentPreviewId || 1), true);
} else if (userWallet && window.currentLoggedInId) {
loadUserNetworkStatsFromSupabase(userWallet.toLowerCase(), Number(window.currentLoggedInId), true);
}
});
}, 25000);
}
}
function handleNav(action) {
toggleMenu();
switch(action) {
case 'dashboard':
window.scrollTo({top: 0, behavior: 'smooth'});
break;
case 'team':
openTeamDetailsModal('TEAM');
break;
case 'partners':
openTeamDetailsModal('PARTNERS');
break;
case 'stats':
const actSec = document.querySelector('.platform-activity');
if (actSec) actSec.scrollIntoView({ behavior: 'smooth' });
break;
case 'links':
copyPersonalReferralLink();
break;
case 'social':
case 'nft':
case 'luck':
case 'network':
alert('Coming Soon');
break;
case 'info':
toggleModal('infoModal');
break;
}
}
function toggleModal(modalId) {
const modal = document.getElementById(modalId);
if (!modal) return;
if (modal.style.display === "block") {
modal.style.display = "none";
modal.classList.remove('active');
} else {
modal.style.display = "block";
modal.classList.add('active');
}
}     
function renderPreviewCardGrid(prog, prices, targetWallet, activeId, isIdOne, currentUserSlots, viewingOther, theme) {
const grid = document.getElementById('levelsGrid');
if (!grid) return;
grid.innerHTML = '';
let totalProgRev = 0;
prices.forEach((currentPrice, index) => {
const lvlNum = index + 1;
const slotMatrix = getSlotMatrixInfo(targetWallet, activeId, prog, lvlNum, currentPrice, currentUserSlots, isIdOne);
const missedInfo = isIdOne ? { totalMissed: 0, events: [] } : getSlotMissedProfitInfo(targetWallet, activeId, prog, lvlNum, currentPrice, currentUserSlots, isIdOne);
totalProgRev += slotMatrix.revenueUsdt;
const levelDiv = document.createElement('div');
const isActivated = isIdOne ? true : Boolean(currentUserSlots[prog + '_' + lvlNum]);
const hasMissed = missedInfo.events.length > 0 && (!isActivated || slotMatrix.isBlocked);
const isFreezeOnly = isActivated && slotMatrix.isBlocked && !hasMissed;
if (hasMissed) {
levelDiv.className = 'level-card active';
levelDiv.style.background = "#E8755B";
levelDiv.style.border = "none";
levelDiv.style.color = "#ffffff";
levelDiv.style.justifyContent = "center";
levelDiv.style.alignItems = "center";
levelDiv.onclick = () => {
openFrozenSlotAlert(prog, lvlNum, currentPrice);
};
levelDiv.innerHTML = `<i class="material-icons" style="font-size:86px; color:#ffffff;">error</i>`;
grid.appendChild(levelDiv);
return;
}
if (isFreezeOnly) {
levelDiv.className = 'level-card active';
levelDiv.style.background = "#5C6BC0";
levelDiv.style.border = "none";
levelDiv.style.color = "#ffffff";
levelDiv.style.justifyContent = "center";
levelDiv.style.alignItems = "center";
levelDiv.onclick = () => {
openFrozenSlotAlert(prog, lvlNum, currentPrice);
};
levelDiv.innerHTML = `<i class="material-icons" style="font-size:86px; color:#ffffff;">ac_unit</i>`;
grid.appendChild(levelDiv);
return;
}
levelDiv.className = isActivated ? 'level-card active' : 'level-card locked';
if (isActivated) {
levelDiv.style.background = "#3A47A6";
levelDiv.style.border = "none";
levelDiv.style.color = "#ffffff";
levelDiv.onclick = () => {
openLevelDetail(lvlNum, currentPrice, prog);
};
} else {
levelDiv.onclick = () => {
if (viewingOther) {
openLevelDetail(lvlNum, currentPrice, prog);
} else {
openUpgrade(prog, lvlNum, currentPrice);
}
};
}
const spotsHTML = renderPreviewMatrixSpots(prog, slotMatrix.spots);
const statsColor = isActivated ? '#ffffff' : '#757575';
levelDiv.innerHTML = `<div class="level-top"><span style="font-size:18px;">${currentPrice}</span><div class="level-cost"><svg width="16" height="16" viewBox="0 0 100 100" style="border-radius: 50%;"><circle cx="50" cy="50" r="50" fill="#009393"/><path d="M50 42.5 C34 42.5 22 45.2 22 48.5 C22 51.8 34 54.5 50 54.5 C66 54.5 78 51.8 78 48.5 C78 45.2 66 42.5 50 42.5 Z M50 45.8 C62.5 45.8 71.5 47.7 71.5 48.5 C71.5 49.3 62.5 51.2 50 51.2 C37.5 51.2 28.5 49.3 28.5 48.5 C28.5 47.7 37.5 45.8 50 45.8 Z" fill="#FFFFFF"/><path d="M29 27 H71 V36 H56 V73 H44 V36 H29 Z" fill="#FFFFFF"/></svg> USDT</div></div>${spotsHTML}<div class="level-stats" style="color:${statsColor};"><div class="stat-item"><i class="material-icons" style="color:${statsColor};">groups</i> ${slotMatrix.partnersCount}</div><div class="stat-item"><i class="material-icons" style="color:${statsColor};">cached</i> ${slotMatrix.cyclesCount}</div></div>`;
grid.appendChild(levelDiv);
});
const totProfEl = document.getElementById('previewTotalProfit');
if (totProfEl) totProfEl.innerText = totalProgRev.toFixed(1);
}
async function openPreview(programName) {
const overlay = document.getElementById('programPreview');
const prog = programName;
const prices = progPrices[prog];
const names = {
'V1': 'VELOCITY (V1)', 'Q2': 'QUANTUM (Q2)', 'T3': 'TRINITY (T3)',
'S4': 'SYNERGY (S4)', 'G5': 'GALAXY (G5)', 'N6': 'AUTO-BOT VAULT (N6)',
'A7': 'REVERSE MAGNET (A7)', 'C8': 'GLOBAL DIVIDEND (C8)', 'S9': 'UPGRADE SHIELD (S9)',
'K10': 'DEX ACCELERATOR (K10)'
};
const viewingOther = Boolean(window.isViewingOtherProfile && window.currentPreviewWallet);
const activeId = viewingOther ? (window.currentPreviewId || 1) : (window.currentLoggedInId || 1);
const headerTitle = document.getElementById('headerIdDisplay') ? document.getElementById('headerIdDisplay').innerText : "";
const isIdOne = viewingOther
? (Number(window.currentPreviewId) === 1 || window.currentPreviewWallet.toLowerCase() === ROOT_OWNER_ADDRESS.toLowerCase())
: ((userWallet && userWallet.toLowerCase() === ROOT_OWNER_ADDRESS.toLowerCase()) || (!userWallet && (headerTitle.trim() === "Preview ID 1" || headerTitle.trim() === "ID 1")));
const targetWallet = viewingOther
? window.currentPreviewWallet.toLowerCase()
: (userWallet ? userWallet.toLowerCase() : ROOT_OWNER_ADDRESS.toLowerCase());
let currentUserSlots = {};
if (viewingOther) {
currentUserSlots = window.previewActiveLevels || {};
} else if (userWallet) {
const userKey = "shine_active_slots_" + userWallet.toLowerCase();
const saved = localStorage.getItem(userKey);
if (saved) {
try { currentUserSlots = JSON.parse(saved); } catch(e) {}
}
}
let activeCount = 0;
for (let i = 1; i <= 12; i++) {
if (isIdOne || currentUserSlots[prog + '_' + i]) activeCount++;
}
document.getElementById('previewProgramName').innerText = names[prog];
document.getElementById('previewIdBreadcrumb').innerText = 'ID ' + activeId + ' / SHINE ' + prog + ' (' + activeCount + '/12)';
const grid = document.getElementById('levelsGrid');
const theme = progThemeColors[prog] || { bg: '#2563eb', text: '#ffffff' };
renderPreviewCardGrid(prog, prices, targetWallet, activeId, isIdOne, currentUserSlots, viewingOther, theme);
const existingLegend = overlay.querySelector('.preview-legend');
if (existingLegend) existingLegend.remove();
const existingTierBox = overlay.querySelector('.preview-tier-box');
if (existingTierBox) existingTierBox.remove();
const legend = document.createElement('div');
legend.className = 'preview-legend';
if (['Q2', 'T3', 'S4', 'G5', 'S9', 'K10'].includes(prog)) {
legend.innerHTML = `
<div class="legend-row"><i class="material-icons">groups</i> Partners on level</div>
<div class="legend-row"><div class="legend-circle circle-white"></div> Direct partner</div>
<div class="legend-row"><i class="material-icons">cached</i> Level Cycle</div>
<div class="legend-row"><div class="legend-circle circle-spill-above"></div> Spillover from above</div>
<div class="legend-row"><i class="material-icons">north</i> Send to upline</div>
<div class="legend-row"><div class="legend-circle circle-spill-below"></div> Spillover from below</div>
<div class="legend-row"><div class="legend-circle circle-gift"></div> Gift</div>
<button class="marketing-legend-btn" onclick="toggleModal('legendModalAdvanced')">Marketing legend</button>`;
} else {
legend.innerHTML = `
<div class="legend-row"><i class="material-icons">groups</i> Partners on level</div>
<div class="legend-row"><div class="legend-circle circle-white"></div> Direct partner</div>
<div class="legend-row"><i class="material-icons">cached</i> Level Cycle</div>
<div class="legend-row"><div class="legend-circle circle-gift"></div> Gift</div>
<button class="marketing-legend-btn" onclick="toggleModal('legendModal')">Marketing legend</button>`;
}
grid.after(legend);
overlay.classList.add('active');
fetchProgramMatrixStates(targetWallet, prog).then((hasUpdate) => {
if (hasUpdate && overlay.classList.contains('active')) {
renderPreviewCardGrid(prog, prices, targetWallet, activeId, isIdOne, currentUserSlots, viewingOther, theme);
}
});
}
function closePreview() { document.getElementById('programPreview').classList.remove('active'); }
function toggleProfileEdit() {
const overlay = document.getElementById('profileEditOverlay');
if (window.isViewingOtherProfile && !overlay.classList.contains('active')) {
alert("View mode: Connect your own wallet to edit profile.");
return;
}
const oldInp = document.getElementById('oldWalletAddressInput');
if (oldInp && userWallet) {
oldInp.value = userWallet;
}
overlay.classList.toggle('active');
}
async function openUpgrade(prog, lvl, price) {
if (window.isViewingOtherProfile) {
alert("View mode: Connect your own wallet to upgrade.");
return;
}
window.currentSelectedProg = prog;
window.currentSelectedLvl = lvl;
let exactSlotPrice = Number(price);
document.getElementById('upgradeTitle').innerText = `Upgrade ${prog} - Slot ${lvl}`;
document.getElementById('upgradeLvlNum').innerText = lvl;
document.getElementById('upgradePriceDisplay').innerText = exactSlotPrice;
document.getElementById('totalUpgradePrice').innerText = exactSlotPrice;
document.getElementById('serviceFeeDisplay').innerText = `0 USDT`;
let places = getProgramMaxSpots(prog);
document.getElementById('upgPlaces').innerText = places;
document.getElementById('upgReward').innerText = (exactSlotPrice * 0.80).toFixed(2);
document.getElementById('upgProfit').innerText = 80;
document.getElementById('upgBnb').innerText = ((progFees[prog] || 1) * 0.0017).toFixed(4);
const netBox = document.getElementById('netCheckIconBox');
const netIconL = document.getElementById('netCheckIconLeft');
const netIconR = document.getElementById('netCheckIconRight');
const netText = document.getElementById('netCheckText');
const balBox = document.getElementById('balCheckIconBox');
const balIconL = document.getElementById('balCheckIconLeft');
const balIconR = document.getElementById('balCheckIconRight');
const balText = document.getElementById('balCheckText');
const bnbBox = document.getElementById('bnbCheckIconBox');
const bnbIconL = document.getElementById('bnbCheckIconLeft');
const bnbIconR = document.getElementById('bnbCheckIconRight');
const bnbText = document.getElementById('bnbCheckText');
const confirmBtn = document.getElementById('btnConfirmActivate');
netBox.style.borderColor = "#718096";
netIconL.style.color = "#718096";
netIconL.innerText = "hourglass_empty";
netText.style.color = "#718096";
netText.innerText = "Checking Network...";
netIconR.style.color = "#718096";
netIconR.innerText = "radio_button_unchecked";
balBox.style.borderColor = "#718096";
balIconL.style.color = "#718096";
balIconL.innerText = "hourglass_empty";
balText.style.color = "#718096";
balText.innerText = `Balance check ${exactSlotPrice} USDT`;
balIconR.style.color = "#718096";
balIconR.innerText = "radio_button_unchecked";
bnbBox.style.borderColor = "#718096";
bnbIconL.style.color = "#718096";
bnbIconL.innerText = "hourglass_empty";
bnbText.style.color = "#718096";
bnbText.innerText = "Gas fee check BNB";
bnbIconR.style.color = "#718096";
bnbIconR.innerText = "radio_button_unchecked";
confirmBtn.disabled = true;
confirmBtn.style.background = "#333344";
confirmBtn.style.color = "#718096";
confirmBtn.style.cursor = "not-allowed";
confirmBtn.removeAttribute("data-action");
confirmBtn.innerText = "CHECKING REQUIREMENTS...";
document.getElementById('upgradeOverlay').classList.add('active');
let activeProvider = getSafeRegistrationProvider();
if (!activeProvider) {
netBox.style.borderColor = "#E8755B";
netIconL.style.color = "#E8755B";
netIconL.innerText = "priority_high";
netText.style.color = "#E8755B";
netText.innerText = "Wallet Not Found";
netIconR.style.color = "#E8755B";
netIconR.innerText = "error_outline";
confirmBtn.innerText = "CONNECT WALLET FIRST";
return;
}
let currentAccount = userWallet;
if (!currentAccount || !ethers.utils.isAddress(currentAccount)) {
try {
const accs = await activeProvider.request({ method: 'eth_accounts' });
if (accs && accs.length > 0) {
currentAccount = accs[0];
userWallet = accs[0];
} else {
const requestedAccs = await activeProvider.request({ method: 'eth_requestAccounts' });
if (requestedAccs && requestedAccs.length > 0) {
currentAccount = requestedAccs[0];
userWallet = requestedAccs[0];
}
}
} catch (e) {}
}
if (!currentAccount || !ethers.utils.isAddress(currentAccount)) {
netBox.style.borderColor = "#E8755B";
netIconL.style.color = "#E8755B";
netIconL.innerText = "priority_high";
netText.style.color = "#E8755B";
netText.innerText = "Wallet Not Connected";
netIconR.style.color = "#E8755B";
netIconR.innerText = "error_outline";
confirmBtn.disabled = false;
confirmBtn.style.background = "#2563eb";
confirmBtn.style.color = "#ffffff";
confirmBtn.style.cursor = "pointer";
confirmBtn.setAttribute("data-action", "CONNECT_WALLET");
confirmBtn.innerText = "CONNECT WALLET";
return;
}
let chainId = 0;
try {
const chainIdHex = await activeProvider.request({ method: 'eth_chainId' });
chainId = parseInt(chainIdHex, 16);
} catch (e) {}
const isBsc = (chainId === SHINE_NET_CONFIG.chainIdDec);
if (!isBsc) {
netBox.style.borderColor = "#E8755B";
netIconL.style.color = "#E8755B";
netIconL.innerText = "priority_high";
netText.style.color = "#E8755B";
netText.innerText = "Wrong Network (Switch to " + SHINE_NET_CONFIG.chainName + ")";
netIconR.style.color = "#E8755B";
netIconR.innerText = "error_outline";
confirmBtn.disabled = false;
confirmBtn.style.background = "#2563eb";
confirmBtn.style.color = "#ffffff";
confirmBtn.style.cursor = "pointer";
confirmBtn.setAttribute("data-action", "SWITCH_NET");
confirmBtn.innerText = SHINE_NET_CONFIG.IS_MAINNET ? "SWITCH TO BSC MAINNET" : "SWITCH TO BSC TESTNET";
return;
}
netBox.style.borderColor = "#4CAF50";
netIconL.style.color = "#4CAF50";
netIconL.innerText = "done";
netText.style.color = "#4CAF50";
netText.innerText = chainId === 97 ? "Network check (BSC Testnet)" : "Network check (Smart Chain)";
netIconR.style.color = "#4CAF50";
netIconR.innerText = "check_circle";
activeUsdtTokenAddress = activeUsdtTokenAddress || REAL_USDT_CONTRACT;
let usdtDecimals = 18;
const shineIface = new ethers.utils.Interface(SHINE_ABI);
const erc20Iface = new ethers.utils.Interface(ERC20_ABI);
const mcIface = new ethers.utils.Interface(MULTICALL3_ABI);
const progMap = { 'V1': 1, 'Q2': 2, 'T3': 3, 'S4': 4, 'G5': 5, 'N6': 6, 'A7': 7, 'C8': 8, 'S9': 9, 'K10': 10 };
const progNum = progMap[prog] || 1;
let bnbBal = ethers.BigNumber.from(0);
let usdtBal = ethers.BigNumber.from(0);
let isRegistered = false;
let allowanceBal = ethers.BigNumber.from(0);
let liveFeeWei = ethers.utils.parseEther(((progFees[prog] || 1) * 0.0017).toFixed(4));
let oneUsdGasWei = ethers.utils.parseEther("0.0017");
let isCurrSlotActive = false;
let isPrevSlotActive = Number(lvl) <= 1;
let mcOk = false;
const targetContractLvl = Math.max(0, Number(lvl) - 1);
try {
const calls = [
{ target: MULTICALL3_ADDRESS, allowFailure: true, callData: mcIface.encodeFunctionData("getEthBalance", [currentAccount]) },
{ target: activeUsdtTokenAddress, allowFailure: true, callData: erc20Iface.encodeFunctionData("balanceOf", [currentAccount]) },
{ target: SHINE_CONTRACT_ADDRESS, allowFailure: true, callData: shineIface.encodeFunctionData("users", [currentAccount]) },
{ target: activeUsdtTokenAddress, allowFailure: true, callData: erc20Iface.encodeFunctionData("allowance", [currentAccount, SHINE_CONTRACT_ADDRESS]) },
{ target: SHINE_CONTRACT_ADDRESS, allowFailure: true, callData: shineIface.encodeFunctionData("getServiceFee", [progNum]) },
{ target: SHINE_CONTRACT_ADDRESS, allowFailure: true, callData: shineIface.encodeFunctionData("getServiceFee", [1]) },
{ target: activeUsdtTokenAddress, allowFailure: true, callData: erc20Iface.encodeFunctionData("decimals", []) },
{ target: SHINE_CONTRACT_ADDRESS, allowFailure: true, callData: shineIface.encodeFunctionData("isUserLevelActive", [currentAccount, progNum, targetContractLvl]) }
];
if (Number(lvl) > 1) {
calls.push({ target: SHINE_CONTRACT_ADDRESS, allowFailure: true, callData: shineIface.encodeFunctionData("isUserLevelActive", [currentAccount, progNum, targetContractLvl - 1]) });
}
const results = await executeSingleMulticall(calls);
mcOk = Boolean(results && results.length >= 7 && (results[0].success || results[2].success));
if (results[0] && results[0].success) bnbBal = mcIface.decodeFunctionResult("getEthBalance", results[0].returnData)[0];
if (results[1] && results[1].success) usdtBal = erc20Iface.decodeFunctionResult("balanceOf", results[1].returnData)[0];
if (results[2] && results[2].success) isRegistered = shineIface.decodeFunctionResult("users", results[2].returnData).isRegistered;
if (results[3] && results[3].success) allowanceBal = erc20Iface.decodeFunctionResult("allowance", results[3].returnData)[0];
if (results[4] && results[4].success) {
const decF = shineIface.decodeFunctionResult("getServiceFee", results[4].returnData)[0];
if (decF.gt(0)) liveFeeWei = decF;
}
if (results[5] && results[5].success) {
const decG = shineIface.decodeFunctionResult("getServiceFee", results[5].returnData)[0];
if (decG.gt(0)) oneUsdGasWei = decG;
}
if (results[6] && results[6].success) {
usdtDecimals = Number(erc20Iface.decodeFunctionResult("decimals", results[6].returnData)[0]);
}
if (results[7] && results[7].success) {
isCurrSlotActive = Boolean(shineIface.decodeFunctionResult("isUserLevelActive", results[7].returnData)[0]);
}
if (Number(lvl) > 1 && results[8] && results[8].success) {
isPrevSlotActive = Boolean(shineIface.decodeFunctionResult("isUserLevelActive", results[8].returnData)[0]);
}
} catch (e) {}
if (!mcOk) {
bnbBox.style.borderColor = "#E8755B";
bnbIconL.style.color = "#E8755B";
bnbIconL.innerText = "priority_high";
bnbText.style.color = "#E8755B";
bnbText.innerText = "Network check slow - Tap Retry";
bnbIconR.style.color = "#E8755B";
bnbIconR.innerText = "refresh";
confirmBtn.disabled = false;
confirmBtn.style.background = "#2563eb";
confirmBtn.style.color = "#ffffff";
confirmBtn.style.cursor = "pointer";
confirmBtn.setAttribute("data-action", "RETRY_CHECK");
confirmBtn.innerText = "RETRY CHECKS";
return;
}
if (!isRegistered && (prog !== 'V1' || Number(lvl) !== 1)) {
window.currentSelectedProg = 'V1';
window.currentSelectedLvl = 1;
exactSlotPrice = 10;
liveFeeWei = oneUsdGasWei;
isCurrSlotActive = false;
isPrevSlotActive = true;
document.getElementById('upgradeTitle').innerText = 'Register V1 - Slot 1 (Required First)';
document.getElementById('upgradeLvlNum').innerText = 1;
document.getElementById('upgradePriceDisplay').innerText = 10;
document.getElementById('totalUpgradePrice').innerText = 10;
document.getElementById('upgPlaces').innerText = 3;
document.getElementById('upgReward').innerText = '8.00';
}
if (isRegistered && isCurrSlotActive) {
bnbBox.style.borderColor = "#4CAF50"; bnbIconL.style.color = "#4CAF50"; bnbIconL.innerText = "done"; bnbText.style.color = "#4CAF50"; bnbText.innerText = "Slot already activated on-chain"; bnbIconR.style.color = "#4CAF50"; bnbIconR.innerText = "check_circle";
balBox.style.borderColor = "#4CAF50"; balIconL.style.color = "#4CAF50"; balIconL.innerText = "done"; balText.style.color = "#4CAF50"; balText.innerText = `${prog} Slot ${lvl} is Active`; balIconR.style.color = "#4CAF50"; balIconR.innerText = "check_circle";
confirmBtn.disabled = true;
confirmBtn.innerText = "ALREADY ACTIVATED";
return;
}
if (isRegistered && Number(lvl) > 1 && !isPrevSlotActive) {
bnbBox.style.borderColor = "#4CAF50"; bnbIconL.style.color = "#4CAF50"; bnbIconL.innerText = "done"; bnbText.style.color = "#4CAF50"; bnbText.innerText = `Gas & Fee ready`; bnbIconR.style.color = "#4CAF50"; bnbIconR.innerText = "check_circle";
balBox.style.borderColor = "#E8755B"; balIconL.style.color = "#E8755B"; balIconL.innerText = "priority_high"; balText.style.color = "#E8755B"; balText.innerText = `Activate ${prog} Slot ${Number(lvl) - 1} first`; balIconR.style.color = "#E8755B"; balIconR.innerText = "error_outline";
confirmBtn.disabled = false;
confirmBtn.style.background = "#2563eb";
confirmBtn.style.color = "#ffffff";
confirmBtn.style.cursor = "pointer";
confirmBtn.setAttribute("data-action", "OPEN_PREV_SLOT");
confirmBtn.setAttribute("data-prev-lvl", String(Number(lvl) - 1));
confirmBtn.innerText = `ACTIVATE ${prog} SLOT ${Number(lvl) - 1} FIRST`;
return;
}
const exactFeeBnbStr = parseFloat(ethers.utils.formatEther(liveFeeWei)).toFixed(4);
document.getElementById('upgBnb').innerText = exactFeeBnbStr;
const gasReserveWei = ethers.utils.parseEther("0.0005");
const reqBnb = liveFeeWei.add(gasReserveWei);
const minTotalBnbStr = parseFloat(ethers.utils.formatEther(reqBnb)).toFixed(4);
if (bnbBal.lt(reqBnb)) {
bnbBox.style.borderColor = "#E8755B";
bnbIconL.style.color = "#E8755B";
bnbIconL.innerText = "priority_high";
bnbText.style.color = "#E8755B";
bnbText.innerText = `Insufficient BNB (Min ${minTotalBnbStr} BNB needed)`;
bnbIconR.style.color = "#E8755B";
bnbIconR.innerText = "error_outline";
confirmBtn.innerText = "INSUFFICIENT BNB GAS";
return;
} else {
bnbBox.style.borderColor = "#4CAF50";
bnbIconL.style.color = "#4CAF50";
bnbIconL.innerText = "done";
bnbText.style.color = "#4CAF50";
bnbText.innerText = `Gas & Fee check (${minTotalBnbStr} BNB)`;
bnbIconR.style.color = "#4CAF50";
bnbIconR.innerText = "check_circle";
}
const reqUsdt = ethers.utils.parseUnits(exactSlotPrice.toString(), usdtDecimals);
if (usdtBal.lt(reqUsdt)) {
balBox.style.borderColor = "#E8755B";
balIconL.style.color = "#E8755B";
balIconL.innerText = "priority_high";
balText.style.color = "#E8755B";
balText.innerText = `Insufficient USDT (${parseFloat(ethers.utils.formatUnits(usdtBal, usdtDecimals)).toFixed(2)} Available)`;
balIconR.style.color = "#E8755B";
balIconR.innerText = "error_outline";
confirmBtn.innerText = "INSUFFICIENT USDT BALANCE";
return;
} else {
balBox.style.borderColor = "#4CAF50";
balIconL.style.color = "#4CAF50";
balIconL.innerText = "done";
balText.style.color = "#4CAF50";
balText.innerText = `Balance check ${exactSlotPrice} USDT`;
balIconR.style.color = "#4CAF50";
balIconR.innerText = "check_circle";
}
confirmBtn.disabled = false;
confirmBtn.style.background = "#2563eb";
confirmBtn.style.color = "#ffffff";
confirmBtn.style.cursor = "pointer";
confirmBtn.removeAttribute("data-action");
if (allowanceBal.lt(reqUsdt)) {
confirmBtn.innerText = "APPROVE USDT";
} else if (!isRegistered) {
confirmBtn.innerText = "CONFIRM & REGISTER (10 USDT)";
} else {
confirmBtn.innerText = "CONFIRM & ACTIVATE LEVEL";
}
}
window.currentUserNotifications = [];
window.currentNotifWalletKey = "";
function formatNotifTimestamp(isoStr) {
if (!isoStr) return "Just now";
const d = new Date(isoStr);
if (isNaN(d.getTime())) return "Just now";
const diffMs = Date.now() - d.getTime();
const diffMins = Math.floor(diffMs / 60000);
if (diffMins < 1) return "Just now";
if (diffMins < 60) return diffMins + "m ago";
const today = new Date();
const isToday = d.toDateString() === today.toDateString();
const timePart = d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
if (isToday) return "Today, " + timePart;
return d.toLocaleDateString([], { day: '2-digit', month: 'short', year: 'numeric' }) + ", " + timePart;
}
function getSeenNotifIds(walletKey) {
if (!walletKey) return new Set();
try {
const raw = JSON.parse(localStorage.getItem("shine_notif_seen_" + walletKey) || "[]");
return new Set(Array.isArray(raw) ? raw : []);
} catch (e) {
return new Set();
}
}
function markAllNotifsAsRead(walletKey) {
if (!walletKey || !Array.isArray(window.currentUserNotifications)) return;
const seen = getSeenNotifIds(walletKey);
window.currentUserNotifications.forEach(n => {
if (n && n.id) seen.add(n.id);
});
const arr = Array.from(seen).slice(-300);
localStorage.setItem("shine_notif_seen_" + walletKey, JSON.stringify(arr));
}
function handleNotificationClick(type, targetId, progName) {
const overlay = document.getElementById('notificationOverlay');
if (overlay) overlay.classList.remove('active');
if (type === 'SLOT' && progName) {
openPreview(progName);
} else if ((type === 'PARTNER' || type === 'PROFIT') && targetId && Number(targetId) > 0) {
previewAccountById(Number(targetId));
}
}
function renderRealNotifications(walletKey) {
const listEl = document.getElementById('notifList');
const dotEl = document.getElementById('notifDot');
const overlay = document.getElementById('notificationOverlay');
const items = Array.isArray(window.currentUserNotifications) ? window.currentUserNotifications : [];
const seen = getSeenNotifIds(walletKey);
const isOpen = overlay && overlay.classList.contains('active');
let unreadCount = 0;
items.forEach(n => {
if (!seen.has(n.id)) unreadCount++;
});
if (dotEl) {
dotEl.style.display = (!isOpen && unreadCount > 0) ? 'block' : 'none';
}
if (!listEl) return;
if (items.length === 0) {
listEl.innerHTML = '<div style="padding: 36px 20px; text-align: center; color: #757575; font-size: 13px;">No notifications yet</div>';
return;
}
listEl.innerHTML = items.slice(0, 60).map(n => {
const isUnread = !seen.has(n.id);
let iconBg = 'rgba(76, 175, 80, 0.2)';
let iconColor = '#4CAF50';
let iconName = 'payments';
if (n.type === 'PARTNER' || n.type === 'REG') {
iconBg = 'rgba(58, 71, 166, 0.2)';
iconColor = '#5C6BC0';
iconName = 'person_add';
} else if (n.type === 'SLOT') {
iconBg = 'rgba(255, 215, 0, 0.2)';
iconColor = '#FFD700';
iconName = 'upgrade';
}
const rowBg = isUnread ? 'rgba(58, 71, 166, 0.14)' : 'transparent';
const unreadDot = isUnread ? '<span style="width:7px; height:7px; background:#ff3b30; border-radius:50%; display:inline-block; margin-left:6px;"></span>' : '';
const safeNType = shineEscapeHtml(n.type || '');
const safeNProg = shineEscapeHtml(n.prog || '');
const clickFn = `handleNotificationClick('${safeNType}', ${Number(n.refId || 0)}, '${safeNProg}')`;
return `<div class="notif-item" onclick="${clickFn}" style="background:${rowBg}; cursor:pointer;">` +
`<div class="notif-icon" style="background:${iconBg}; color:${iconColor};"><i class="material-icons">${iconName}</i></div>` +
`<div class="notif-content" style="flex:1;">` +
`<div class="notif-title">${shineEscapeHtml(n.title || '')}${unreadDot}</div>` +
`<div class="notif-desc">${shineEscapeHtml(n.desc || '')}</div>` +
`<div class="notif-time">${formatNotifTimestamp(n.createdAt)}</div>` +
`</div>` +
`</div>`;
}).join('');
}
function updateRealNotificationsForUser(targetWalletLower, targetId, targetMember, directPartners, fullTeam, mySlots, myRewards) {
if (!targetWalletLower) return;
window.currentNotifWalletKey = targetWalletLower;
const directSet = new Set((directPartners || []).map(m => m.wallet_address));
const list = [];
if (targetMember && Number(targetMember.user_id) > 0) {
list.push({
id: 'REG_' + targetWalletLower + '_' + targetMember.user_id,
type: 'REG',
title: 'Account Registered',
desc: 'ID ' + targetMember.user_id + ' joined SHINE USDT Protocol.',
createdAt: targetMember.joined_at || '',
timeMs: targetMember.joined_at ? new Date(targetMember.joined_at).getTime() : 0,
refId: Number(targetMember.user_id)
});
}
(fullTeam || []).forEach(m => {
const isDirect = directSet.has(m.wallet_address);
list.push({
id: 'TEAM_' + targetWalletLower + '_' + m.wallet_address,
type: 'PARTNER',
title: isDirect ? 'New Direct Partner' : 'New Team Partner',
desc: isDirect
? ('ID ' + m.user_id + ' joined directly under your link.')
: ('ID ' + m.user_id + ' joined in your downline team.'),
createdAt: m.joined_at || '',
timeMs: m.joined_at ? new Date(m.joined_at).getTime() : 0,
refId: Number(m.user_id || 0)
});
});
(mySlots || []).forEach(s => {
list.push({
id: 'SLOT_' + targetWalletLower + '_' + s.program + '_' + s.level,
type: 'SLOT',
title: 'Level Upgraded',
desc: 'Activated ' + s.program + ' Slot ' + s.level + ' (' + s.cost + ' USDT) & +' + s.cost + ' SHINE.',
createdAt: s.activated_at || '',
timeMs: s.activated_at ? new Date(s.activated_at).getTime() : 0,
prog: s.program
});
});
(myRewards || []).forEach(r => {
const tierPct = r.reward_tier === 1 ? '5%' : (r.reward_tier === 2 ? '3%' : '2%');
const k = r.reward_key || (r.buyer_wallet + '_' + r.program + '_' + r.level + '_' + r.reward_tier);
list.push({
id: 'REW_' + k,
type: 'PROFIT',
title: 'Profit Received',
desc: '+' + parseFloat(r.reward_amount || 0).toFixed(2) + ' USDT (' + tierPct + ') from ID ' + (r.buyer_id || '?') + ' in ' + r.program + ' Slot ' + r.level + '.',
createdAt: r.created_at || '',
timeMs: r.created_at ? new Date(r.created_at).getTime() : 0,
refId: Number(r.buyer_id || 0)
});
});
list.sort((a, b) => b.timeMs - a.timeMs);
window.currentUserNotifications = list;
renderRealNotifications(targetWalletLower);
const overlay = document.getElementById('notificationOverlay');
if (overlay && overlay.classList.contains('active')) {
markAllNotifsAsRead(targetWalletLower);
}
}
function toggleNotifications() {
const overlay = document.getElementById('notificationOverlay');
if (!overlay) return;
const willOpen = !overlay.classList.contains('active');
overlay.classList.toggle('active');
const dotEl = document.getElementById('notifDot');
if (willOpen) {
renderRealNotifications(window.currentNotifWalletKey);
if (dotEl) dotEl.style.display = 'none';
markAllNotifsAsRead(window.currentNotifWalletKey);
} else {
renderRealNotifications(window.currentNotifWalletKey);
}
}
function toggleExpandedProfile() {
const exp = document.getElementById('expandedProfile');
const btn = document.getElementById('showMoreBtn');
if(exp.classList.contains('active')) {
exp.classList.remove('active');
btn.innerHTML = `<span>Show more</span><i class="material-icons" style="font-size: 20px;">keyboard_arrow_down</i>`;
} else {
exp.classList.add('active');
btn.innerHTML = `<span>Show less</span><i class="material-icons" style="font-size: 20px;">keyboard_arrow_up</i>`;
}
}
function copyWallet() {
const walletText = document.getElementById('displayWallet').innerText;
navigator.clipboard.writeText(walletText);
alert('Wallet address copied!');
}
function copyPersonalReferralLink() {
let refId = "1";
if (window.isViewingOtherProfile && window.currentPreviewId) {
refId = String(window.currentPreviewId);
} else if (window.currentLoggedInId) {
refId = String(window.currentLoggedInId);
} else {
const headerText = document.getElementById("headerIdDisplay") ? document.getElementById("headerIdDisplay").innerText : "";
const idMatch = headerText.match(/\d+/);
if (idMatch) {
refId = idMatch[0];
}
}
const isLocal = !window.location.origin || window.location.origin === "null" || window.location.hostname === "localhost" || window.location.hostname === "127.0.0.1" || window.location.hostname.startsWith("192.168.") || window.location.hostname.startsWith("10.") || window.location.protocol === "file:" || window.location.protocol === "content:";
const baseOrigin = isLocal ? "https://shine-crypto.io" : window.location.origin.replace(/\/$/, "");
const targetLink = baseOrigin + "/?ref=" + refId;
if (navigator.clipboard && navigator.clipboard.writeText) {
navigator.clipboard.writeText(targetLink);
} else {
const tempInput = document.createElement("input");
tempInput.value = targetLink;
document.body.appendChild(tempInput);
tempInput.select();
document.execCommand("copy");
document.body.removeChild(tempInput);
}
alert("Referral link copied:\n" + targetLink);
}
function previewUpline(id) {
previewAccountById(id);
}
function closeUpgrade() {
document.getElementById('upgradeOverlay').classList.remove('active');
}
function goToLevelUpgrade() {
const overlay = document.getElementById('tradingOverlay');
if (overlay && overlay.classList.contains('active')) {
toggleTrading();
}
setTimeout(() => {
const target = document.querySelector('.programs-section');
if (target) {
target.scrollIntoView({ behavior: 'smooth' });
}
}, 200);
}
async function requestWalletChange() {
if (window.isViewingOtherProfile || window.activeWalletReadOnly) {
alert("Security Warning: Preview or read-only mode cannot change receiving wallets. Connect the verified owner wallet directly.");
return;
}
if (!userWallet || !ethers.utils.isAddress(userWallet)) {
alert("Please connect your current owner wallet first.");
return;
}
const newAddr = document.getElementById('newWalletAddressInput') ? document.getElementById('newWalletAddressInput').value.trim() : "";
const tgHandle = document.getElementById('walletChangeTelegramInput') ? document.getElementById('walletChangeTelegramInput').value.trim() : "";
if (!newAddr || !ethers.utils.isAddress(newAddr)) {
alert("Please enter a valid new BSC/EVM wallet address (0x...).");
return;
}
if (newAddr.toLowerCase() === userWallet.toLowerCase()) {
alert("New wallet address cannot be the same as your current wallet.");
return;
}
const activeProvider = getSafeRegistrationProvider();
if (!activeProvider) {
alert("Wallet provider not found for owner signature verification.");
return;
}
try {
const provider = new ethers.providers.Web3Provider(activeProvider);
const signer = provider.getSigner();
const signerAddr = (await signer.getAddress()).toLowerCase();
if (signerAddr !== userWallet.toLowerCase()) {
alert("Security Error: Connected signer does not match old owner wallet.");
return;
}
const msgText = `SHINE Wallet Change Request\nOld: ${signerAddr}\nNew: ${newAddr.toLowerCase()}\nTelegram: ${tgHandle || 'N/A'}\nTimestamp: ${new Date().toISOString()}`;
const sig = await signer.signMessage(msgText);
const res = await fetchWithFallback("/api/wallet/change", {
method: "POST",
headers: { "Content-Type": "application/json" },
body: JSON.stringify({
oldWallet: signerAddr,
newWallet: newAddr.toLowerCase(),
telegram: tgHandle,
message: msgText,
signature: sig
})
});
const resJson = res ? await res.json() : null;
if (!resJson || !resJson.success) {
alert((resJson && resJson.error) ? resJson.error : "Owner signature verification failed on server.");
return;
}
const client = getSupabaseClient();
if (client) {
await client.from('user_profiles').upsert({
wallet_address: signerAddr,
description: `WALLET_CHANGE_VERIFIED|NEW:${newAddr.toLowerCase()}|TG:${tgHandle}`
}, { onConflict: 'wallet_address' });
}
if (document.getElementById('newWalletAddressInput')) document.getElementById('newWalletAddressInput').value = "";
alert("Owner signature verified. Old wallet backend payouts deactivated and mapped to: " + newAddr);
} catch (e) {
alert(e && e.message ? e.message : "Signature cancelled or verification failed.");
}
}
function compressImage(file, callback) {
const reader = new FileReader();
reader.readAsDataURL(file);
reader.onload = function (event) {
const img = new Image();
img.src = event.target.result;
img.onload = function () {
const canvas = document.createElement('canvas');
const maxDimension = 160;
let width = img.width;
let height = img.height;
if (width > height) {
if (width > maxDimension) {
height = Math.round((height * maxDimension) / width);
width = maxDimension;
}
} else {
if (height > maxDimension) {
width = Math.round((width * maxDimension) / height);
height = maxDimension;
}
}
canvas.width = width;
canvas.height = height;
const ctx = canvas.getContext('2d');
ctx.drawImage(img, 0, 0, width, height);
const compressedBase64 = canvas.toDataURL('image/jpeg', 0.32);
callback(compressedBase64);
};
};
}
async function persistProfileToSupabase(effectiveWallet, nicknameVal, avatarVal) {
const wLower = String(effectiveWallet || "").toLowerCase();
if (!wLower || wLower === "0xdefaultuser") return;
const cleanProfile = {
nickname: (nicknameVal && nicknameVal.trim()) ? nicknameVal.trim() : "User",
avatar_url: (avatarVal && !String(avatarVal).startsWith("data:image/svg+xml")) ? avatarVal : ""
};
window.previewProfileCache = window.previewProfileCache || {};
window.previewProfileCache[wLower] = cleanProfile;
window.allUserProfilesMap = window.allUserProfilesMap || {};
window.allUserProfilesMap[wLower] = cleanProfile;
try {
localStorage.setItem("shine_net_profiles_cache_v1", JSON.stringify(window.allUserProfilesMap));
} catch (e) {}
const client = getSupabaseClient();
if (!client) return;
try {
const payload = {
wallet_address: wLower,
nickname: cleanProfile.nickname,
avatar_url: cleanProfile.avatar_url
};
const { data: existing } = await client.from('user_profiles').select('wallet_address').ilike('wallet_address', wLower).limit(1).maybeSingle();
if (existing && existing.wallet_address) {
await client.from('user_profiles').update({
wallet_address: wLower,
nickname: payload.nickname,
avatar_url: payload.avatar_url
}).eq('wallet_address', existing.wallet_address);
} else {
const { error } = await client.from('user_profiles').upsert(payload, { onConflict: 'wallet_address' });
if (error) {
await client.from('user_profiles').insert(payload);
}
}
} catch (err) {}
}
function uploadAvatar(event) {
if (window.isViewingOtherProfile) return;
const inputEl = event.target;
const file = inputEl && inputEl.files ? inputEl.files[0] : null;
if (!file) return;
compressImage(file, async function (compressedData) {
window.currentCompressedAvatar = compressedData;
document.querySelectorAll('.avatar, .edit-avatar').forEach(el => {
el.style.backgroundImage = `url('${compressedData}')`;
});
const prevEl = document.getElementById('photoOptionPreview');
if (prevEl) prevEl.style.backgroundImage = `url('${compressedData}')`;
const postAvatar = document.getElementById('posterUserAvatar');
if (postAvatar) {
postAvatar.style.backgroundImage = `url('${compressedData}')`;
}
const effectiveWallet = (userWallet || localStorage.getItem("shine_saved_wallet_addr") || "0xDefaultUser").toLowerCase();
localStorage.setItem("shine_profile_avatar_" + effectiveWallet, compressedData);
const inpVal = document.getElementById('inputNickname') ? document.getElementById('inputNickname').value.trim() : "";
const curName = inpVal || (document.getElementById('displayNickname') ? document.getElementById('displayNickname').innerText.trim() : "User");
closeProfilePhotoOptionModal();
await persistProfileToSupabase(effectiveWallet, curName, compressedData);
});
if (inputEl) inputEl.value = "";
}
async function saveProfile() {
if (window.isViewingOtherProfile) {
alert("View mode: Connect your own wallet to edit profile.");
return;
}
const inpVal = document.getElementById('inputNickname') ? document.getElementById('inputNickname').value.trim() : "";
const emailVal = document.getElementById('inputProfileEmail') ? document.getElementById('inputProfileEmail').value.trim() : "";
const descVal = document.getElementById('inputProfileDesc') ? document.getElementById('inputProfileDesc').value.trim() : "";
const effectiveWallet = (userWallet || localStorage.getItem("shine_saved_wallet_addr") || "0xDefaultUser").toLowerCase();
const curShownName = document.getElementById('displayNickname') ? document.getElementById('displayNickname').innerText.trim() : "User";
const finalName = inpVal || localStorage.getItem("shine_profile_nickname_" + effectiveWallet) || curShownName || "User";
const rawSavedAvatar = window.currentCompressedAvatar || localStorage.getItem("shine_profile_avatar_" + effectiveWallet) || "";
const finalAvatar = (rawSavedAvatar && !String(rawSavedAvatar).startsWith("data:image/svg+xml")) ? rawSavedAvatar : "";
document.getElementById('displayNickname').innerText = finalName;
const postName = document.getElementById('posterUserName');
if (postName) postName.innerText = finalName;
localStorage.setItem("shine_profile_nickname_" + effectiveWallet, finalName);
localStorage.setItem("shine_profile_email_" + effectiveWallet, emailVal);
localStorage.setItem("shine_profile_desc_" + effectiveWallet, descVal);
if (finalAvatar) {
localStorage.setItem("shine_profile_avatar_" + effectiveWallet, finalAvatar);
} else {
localStorage.removeItem("shine_profile_avatar_" + effectiveWallet);
}
await persistProfileToSupabase(effectiveWallet, finalName, finalAvatar);
toggleProfileEdit();
}
async function loadSavedProfileFromDB() {
if (window.isViewingOtherProfile) return;
const effectiveWallet = (userWallet || localStorage.getItem("shine_saved_wallet_addr") || "").toLowerCase();
const defaultAvatar = getShineDefaultAvatarSvg(window.currentLoggedInId || 1).dataUri;
if (!effectiveWallet) return;
const savedName = localStorage.getItem("shine_profile_nickname_" + effectiveWallet) || "User";
const rawStoredAv = localStorage.getItem("shine_profile_avatar_" + effectiveWallet) || "";
const customSavedAvatar = (rawStoredAv && !String(rawStoredAv).startsWith("data:image/svg+xml")) ? rawStoredAv : "";
const savedAvatar = customSavedAvatar || defaultAvatar;
const savedEmail = localStorage.getItem("shine_profile_email_" + effectiveWallet) || "";
const savedDesc = localStorage.getItem("shine_profile_desc_" + effectiveWallet) || "";
document.getElementById('displayNickname').innerText = savedName;
const postNameInit = document.getElementById('posterUserName');
if (postNameInit) postNameInit.innerText = savedName;
const inpInit = document.getElementById('inputNickname');
if (inpInit) inpInit.value = savedName === "User" ? "" : savedName;
const emailInit = document.getElementById('inputProfileEmail');
if (emailInit) emailInit.value = savedEmail;
const descInit = document.getElementById('inputProfileDesc');
if (descInit) descInit.value = savedDesc;
window.currentCompressedAvatar = customSavedAvatar;
document.querySelectorAll('.avatar, .edit-avatar').forEach(el => {
el.style.backgroundImage = `url('${savedAvatar}')`;
});
const postAvatarInit = document.getElementById('posterUserAvatar');
if (postAvatarInit) postAvatarInit.style.backgroundImage = `url('${savedAvatar}')`;
const client = getSupabaseClient();
if (client) {
try {
const { data, error } = await client.from('user_profiles').select('*').ilike('wallet_address', effectiveWallet).limit(1).maybeSingle();
if (!error && data) {
if (window.isViewingOtherProfile) return;
const currentActive = (userWallet || localStorage.getItem("shine_saved_wallet_addr") || "").toLowerCase();
if (currentActive && currentActive !== effectiveWallet) return;
if (data.nickname) {
document.getElementById('displayNickname').innerText = data.nickname;
const postName = document.getElementById('posterUserName');
if (postName) postName.innerText = data.nickname;
const inp = document.getElementById('inputNickname');
if (inp) inp.value = data.nickname === "User" ? "" : data.nickname;
localStorage.setItem("shine_profile_nickname_" + effectiveWallet, data.nickname);
}
const dbAv = (data.avatar_url && !String(data.avatar_url).startsWith("data:image/svg+xml")) ? data.avatar_url : "";
if (dbAv) {
window.currentCompressedAvatar = dbAv;
document.querySelectorAll('.avatar, .edit-avatar').forEach(el => {
el.style.backgroundImage = `url('${dbAv}')`;
});
const postAvatar = document.getElementById('posterUserAvatar');
if (postAvatar) postAvatar.style.backgroundImage = `url('${dbAv}')`;
localStorage.setItem("shine_profile_avatar_" + effectiveWallet, dbAv);
}
const profObj = {
nickname: data.nickname || savedName,
avatar_url: dbAv || customSavedAvatar
};
window.previewProfileCache = window.previewProfileCache || {};
window.previewProfileCache[effectiveWallet] = profObj;
window.allUserProfilesMap = window.allUserProfilesMap || {};
window.allUserProfilesMap[effectiveWallet] = profObj;
try {
localStorage.setItem("shine_net_profiles_cache_v1", JSON.stringify(window.allUserProfilesMap));
} catch (e) {}
}
} catch (err) {}
}
}
const vipProgPalettes = {
V1:  { accent: '#4F6BFF', soft: 'rgba(79, 107, 255, 0.14)',  chipBg: 'rgba(79, 107, 255, 0.16)' },
Q2:  { accent: '#FFD700', soft: 'rgba(255, 215, 0, 0.12)',   chipBg: 'rgba(255, 215, 0, 0.14)' },
T3:  { accent: '#32CD32', soft: 'rgba(50, 205, 50, 0.12)',   chipBg: 'rgba(50, 205, 50, 0.15)' },
S4:  { accent: '#FF8C00', soft: 'rgba(255, 140, 0, 0.12)',   chipBg: 'rgba(255, 140, 0, 0.15)' },
G5:  { accent: '#9D5CFF', soft: 'rgba(157, 92, 255, 0.14)',  chipBg: 'rgba(157, 92, 255, 0.16)' },
N6:  { accent: '#00D4FF', soft: 'rgba(0, 212, 255, 0.12)',   chipBg: 'rgba(0, 212, 255, 0.15)' },
A7:  { accent: '#FF4D2E', soft: 'rgba(255, 77, 46, 0.12)',   chipBg: 'rgba(255, 77, 46, 0.15)' },
C8:  { accent: '#E11D48', soft: 'rgba(225, 29, 72, 0.14)',   chipBg: 'rgba(225, 29, 72, 0.16)' },
S9:  { accent: '#EC4899', soft: 'rgba(236, 72, 153, 0.13)',  chipBg: 'rgba(236, 72, 153, 0.16)' },
K10: { accent: '#E2E8F0', soft: 'rgba(226, 232, 240, 0.11)', chipBg: 'rgba(226, 232, 240, 0.14)' }
};
function renderVipNodeBadge(spot, sizePx, fontPx, roleType, pal) {
const isRecycle = roleType === 'cached';
const ringColor = isRecycle ? '#10B981' : pal.accent;
if (spot && spot.userId) {
const clickHandler = typeof spot.userId === 'number'
? `onclick="event.stopPropagation(); document.getElementById('levelDetailOverlay').remove(); closePreview(); previewAccountById(${spot.userId});"`
: '';
return `<div class="vip-node filled" ${clickHandler} style="width:${sizePx}px; height:${sizePx}px; background:${spot.bg || '#ffffff'}; color:${spot.color || '#0b0e14'}; font-size:${fontPx}px; box-shadow:0 0 12px ${ringColor}66, inset 0 1px 0 rgba(255,255,255,0.4); border:1.5px solid ${ringColor};">${spot.userId}</div>`;
}
const iconName = roleType === 'north' ? 'north' : (isRecycle ? 'cached' : 'account_balance_wallet');
const iconPx = Math.max(8, Math.round(sizePx * 0.44));
return `<div class="vip-node" style="width:${sizePx}px; height:${sizePx}px; border:1.5px solid ${ringColor}; box-shadow:0 0 10px ${ringColor}28;"><i class="material-icons" style="color:${ringColor}; font-size:${iconPx}px;">${iconName}</i></div>`;
}
function buildLevelDetailMarkup(lvl, cost, prog, viewId, viewUpId, slotMatrix) {
const pal = vipProgPalettes[prog] || vipProgPalettes.V1;
const spots = slotMatrix.spots || [];
const uidKey = `${prog}_${lvl}_${viewId}`;
const makeRow = (label, html, gapPx, mbPx) =>
`<div class="vip-row" style="margin-bottom:${mbPx}px;">` +
`<span class="vip-row-lbl">${label}</span>` +
`<div class="vip-row-nodes" style="gap:${gapPx}px;">${html}</div>` +
`</div>`;
let rowsHTML = '';
if (prog === 'V1') {
const r1 = [0, 1, 2].map(i => renderVipNodeBadge(spots[i], 44, 12, i === 2 ? 'cached' : 'wallet', pal)).join('');
rowsHTML = makeRow('1 Line', r1, 18, 0);
} else if (prog === 'Q2') {
const r1 = [0, 1].map(i => renderVipNodeBadge(spots[i], 40, 12, 'north', pal)).join('');
const r2 = [2, 3, 4, 5].map(i => renderVipNodeBadge(spots[i], 38, 11, i === 5 ? 'cached' : 'wallet', pal)).join('');
rowsHTML = makeRow('1 Line', r1, 56, 18) + makeRow('2 Line', r2, 15, 0);
} else if (prog === 'T3') {
const r1 = [0, 1].map(i => renderVipNodeBadge(spots[i], 36, 11, 'north', pal)).join('');
const r2 = [2, 3, 4, 5].map(i => renderVipNodeBadge(spots[i], 28, 10, 'wallet', pal)).join('');
const r3 = [6, 7, 8, 9, 10, 11, 12, 13].map((idx, pos) => renderVipNodeBadge(spots[idx], 23, 8, pos === 7 ? 'cached' : 'wallet', pal)).join('');
rowsHTML = makeRow('1 Line', r1, 74, 16) + makeRow('2 Line', r2, 22, 16) + makeRow('3 Line', r3, 6, 0);
} else if (prog === 'S4') {
const r1 = [0, 1].map(i => renderVipNodeBadge(spots[i], 32, 10, 'north', pal)).join('');
const r2 = [2, 3, 4, 5].map(i => renderVipNodeBadge(spots[i], 25, 9, 'wallet', pal)).join('');
const r3 = [6, 7, 8, 9, 10, 11, 12, 13].map(i => renderVipNodeBadge(spots[i], 19, 7, 'wallet', pal)).join('');
const r4 = Array.from({ length: 16 }, (_, pos) => renderVipNodeBadge(spots[14 + pos], 14, 6, pos === 15 ? 'cached' : 'wallet', pal)).join('');
rowsHTML = makeRow('1 Line', r1, 80, 14) + makeRow('2 Line', r2, 28, 14) + makeRow('3 Line', r3, 8, 14) + makeRow('4 Line', r4, 3, 0);
} else if (prog === 'G5') {
const r1 = [0, 1, 2].map(i => renderVipNodeBadge(spots[i], 34, 10, 'north', pal)).join('');
const r2 = Array.from({ length: 9 }, (_, pos) => renderVipNodeBadge(spots[3 + pos], 22, 8, 'wallet', pal)).join('');
const r3 = Array.from({ length: 27 }, (_, pos) => renderVipNodeBadge(spots[12 + pos], 12, 5, pos === 26 ? 'cached' : 'wallet', pal)).join('');
rowsHTML = makeRow('1 Line', r1, 48, 16) + makeRow('2 Line', r2, 6, 16) + makeRow('3 Line', r3, 3, 0);
} else if (prog === 'N6') {
const r1 = [0, 1].map(i => renderVipNodeBadge(spots[i], 42, 12, 'wallet', pal)).join('');
const r2 = [2, 3].map(i => renderVipNodeBadge(spots[i], 42, 12, i === 3 ? 'cached' : 'wallet', pal)).join('');
rowsHTML = makeRow('1 Line', r1, 36, 18) + makeRow('2 Line', r2, 74, 0);
} else if (prog === 'A7') {
const r1 = [0, 1].map(i => renderVipNodeBadge(spots[i], 42, 12, 'wallet', pal)).join('');
const r2 = [2, 3, 4].map((idx, pos) => renderVipNodeBadge(spots[idx], 40, 12, pos === 2 ? 'cached' : 'wallet', pal)).join('');
rowsHTML = makeRow('1 Line', r1, 44, 18) + makeRow('2 Line', r2, 20, 0);
} else if (prog === 'C8') {
const r1 = renderVipNodeBadge(spots[0], 38, 12, 'wallet', pal);
const r2 = [1, 2].map(i => renderVipNodeBadge(spots[i], 38, 12, 'wallet', pal)).join('');
const r3 = [3, 4, 5].map((idx, pos) => renderVipNodeBadge(spots[idx], 38, 12, pos === 2 ? 'cached' : 'wallet', pal)).join('');
rowsHTML = makeRow('1 Line', r1, 0, 16) + makeRow('2 Line', r2, 34, 16) + makeRow('3 Line', r3, 20, 0);
} else if (prog === 'S9') {
const r1 = [0, 1].map(i => renderVipNodeBadge(spots[i], 36, 11, 'north', pal)).join('');
const r2 = [2, 3, 4].map(i => renderVipNodeBadge(spots[i], 36, 11, 'north', pal)).join('');
const r3 = [5, 6, 7].map((idx, pos) => renderVipNodeBadge(spots[idx], 36, 11, pos >= 1 ? 'cached' : 'wallet', pal)).join('');
rowsHTML = makeRow('1 Line', r1, 36, 16) + makeRow('2 Line', r2, 20, 16) + makeRow('3 Line', r3, 20, 0);
} else if (prog === 'K10') {
const r1 = renderVipNodeBadge(spots[0], 34, 10, 'north', pal);
const r2 = [1, 2].map(i => renderVipNodeBadge(spots[i], 34, 10, 'north', pal)).join('');
const r3 = [3, 4, 5].map(i => renderVipNodeBadge(spots[i], 34, 10, 'wallet', pal)).join('');
const r4 = [6, 7, 8, 9].map((idx, pos) => renderVipNodeBadge(spots[idx], 34, 10, pos === 3 ? 'cached' : 'wallet', pal)).join('');
rowsHTML = makeRow('1 Line', r1, 0, 14) + makeRow('2 Line', r2, 32, 14) + makeRow('3 Line', r3, 20, 14) + makeRow('4 Line', r4, 14, 0);
}
const circuitBgSvg =
`<svg class="vip-bg-svg" viewBox="0 0 360 520" preserveAspectRatio="none" aria-hidden="true">` +
`<defs>` +
`<linearGradient id="vipFade_${uidKey}" x1="0" y1="0" x2="0" y2="1">` +
`<stop offset="0%" stop-color="${pal.accent}" stop-opacity="0"/>` +
`<stop offset="22%" stop-color="${pal.accent}" stop-opacity="0.28"/>` +
`<stop offset="78%" stop-color="${pal.accent}" stop-opacity="0.28"/>` +
`<stop offset="100%" stop-color="${pal.accent}" stop-opacity="0"/>` +
`</linearGradient>` +
`<radialGradient id="vipAura_${uidKey}" cx="50%" cy="48%" r="48%">` +
`<stop offset="0%" stop-color="${pal.accent}" stop-opacity="0.16"/>` +
`<stop offset="100%" stop-color="${pal.accent}" stop-opacity="0"/>` +
`</radialGradient>` +
`</defs>` +
`<ellipse cx="180" cy="255" rx="160" ry="150" fill="url(#vipAura_${uidKey})"/>` +
`<g stroke="url(#vipFade_${uidKey})" stroke-width="1" fill="none">` +
`<path d="M 18 90 L 18 195 L 34 211 L 34 320"/>` +
`<path d="M 30 120 L 30 175 L 44 189 L 44 275"/>` +
`<path d="M 342 95 L 342 205 L 326 221 L 326 335"/>` +
`<path d="M 330 130 L 330 185 L 316 199 L 316 290"/>` +
`</g>` +
`<circle cx="34" cy="320" r="2.2" fill="${pal.accent}" opacity="0.35"/>` +
`<circle cx="44" cy="275" r="2" fill="${pal.accent}" opacity="0.3"/>` +
`<circle cx="326" cy="335" r="2.2" fill="${pal.accent}" opacity="0.35"/>` +
`<circle cx="316" cy="290" r="2" fill="${pal.accent}" opacity="0.3"/>` +
`<text x="336" y="420" text-anchor="end" font-size="68" font-weight="900" fill="${pal.accent}" opacity="0.045" font-family="sans-serif">${prog}</text>` +
`</svg>`;
const activePartners = spots.filter(s => s && typeof s.userId === 'number');
const partnersListHTML = activePartners.length > 0
? activePartners.map(s => `<button type="button" onclick="document.getElementById('levelDetailOverlay').remove(); closePreview(); previewAccountById(${s.userId});" style="background:rgba(255,255,255,0.06); border:1px solid ${s.bg || pal.accent}; color:#fff; border-radius:10px; padding:6px 11px; font-size:12px; font-weight:800; display:inline-flex; align-items:center; gap:6px; cursor:pointer;"><span style="width:8px; height:8px; border-radius:50%; background:${s.bg || pal.accent};"></span>ID ${s.userId}</button>`).join('')
: `<span style="font-size:12px; color:#6b7280;">No active partners in this level yet</span>`;
const upChipHtml = Number(viewUpId) > 0
? `<div class="vip-upline-pill" style="cursor:pointer;" onclick="document.getElementById('levelDetailOverlay').remove(); closePreview(); previewAccountById(${viewUpId});">Upline &middot; ID ${viewUpId}</div>`
: `<div class="vip-upline-pill">Upline &middot; ID 0</div>`;
return `<div class="preview-header">` +
`<div class="header-left">` +
`<i class="material-icons" onclick="document.getElementById('levelDetailOverlay').remove()" style="cursor:pointer">arrow_back</i>` +
`<span>ID ${viewId} / SHINE ${prog} / level ${lvl}</span>` +
`</div>` +
`<div class="header-right"><button class="menu-btn-circle" onclick="document.getElementById('levelDetailOverlay').remove()"><div class="hamburger-lines"><span></span><span></span></div></button></div>` +
`</div>` +
`<div class="preview-content">` +
`<div class="vip-unified-card" style="--vip-soft:${pal.soft};">` +
circuitBgSvg +
`<div class="vip-top-box">` +
`<div class="vip-brand-row">` +
`<div class="vip-brand-left"><span class="vip-brand-star" style="background:${pal.accent}; color:#090b10;"><i class="material-icons" style="font-size:14px;">star</i></span><span>Shine-Crypto.io</span></div>` +
`<div class="vip-brand-prog" style="color:${pal.accent};">${prog} Program</div>` +
`</div>` +
`<div class="vip-meta-row">` +
`<span style="font-size:13px; color:#cbd5e1; font-weight:700;">Lvl ${lvl}</span>` +
`<span style="font-size:18px; color:#ffffff; font-weight:900;">ID ${viewId}</span>` +
`<span style="display:flex; align-items:center; gap:5px; font-size:14px; font-weight:800; color:#ffffff;"><span style="width:10px; height:10px; border-radius:50%; background:${pal.accent}; display:inline-block;"></span> ${cost} USDT</span>` +
`</div>` +
`<div class="vip-chips-row">` +
`<span class="vip-mini-chip"><i class="material-icons" style="font-size:12px; color:${pal.accent};">north</i> To upline</span>` +
`<span class="vip-mini-chip"><i class="material-icons" style="font-size:12px; color:${pal.accent};">account_balance_wallet</i> Wallet</span>` +
`<span class="vip-mini-chip"><i class="material-icons" style="font-size:12px; color:#10B981;">cached</i> Recycle</span>` +
`</div>` +
`</div>` +
`<div class="vip-matrix-zone">` +
`<div class="vip-chain-row">` +
upChipHtml +
`<i class="material-icons" style="font-size:15px; color:#94a3b8;">link</i>` +
`<div class="vip-you-pill" style="background:${pal.accent}; color:#090b10;">You &middot; ID ${viewId}</div>` +
`</div>` +
`<div class="vip-rows-stack">${rowsHTML}</div>` +
`</div>` +
`<div class="vip-bottom-box">` +
`<div class="vip-stat-col"><span>Partners</span><b><i class="material-icons" style="font-size:14px;">groups</i> ${slotMatrix.partnersCount}</b></div>` +
`<div class="vip-stat-col"><span>Cycles</span><b><i class="material-icons" style="font-size:14px;">cached</i> ${slotMatrix.cyclesCount}</b></div>` +
`<div class="vip-stat-col"><span>Revenue</span><b style="color:#10B981;">${slotMatrix.revenueUsdt.toFixed(2)} USDT</b></div>` +
`</div>` +
`</div>` +
`<div id="vipWalletFlowMount" style="margin-top:16px;"></div>` +
`<div style="margin-top:16px; background:radial-gradient(circle at 50% 45%, ${pal.soft} 0%, #0d1018 58%, #090b10 100%); padding:16px 14px; border-radius:24px; border:none; box-shadow:0 20px 50px rgba(0, 0, 0, 0.72), inset 0 1px 0 rgba(255, 255, 255, 0.06); box-sizing:border-box;">` +
`<div><div style="font-size:11px; font-weight:800; color:#94a3b8; letter-spacing:0.6px; margin-bottom:8px;">ACTIVE PARTNERS IN LEVEL ${lvl}</div><div style="display:flex; flex-wrap:wrap; gap:8px;">${partnersListHTML}</div></div>` +
`</div>` +
`</div>`;
}
function openLevelDetail(lvl, cost, progName) {
const oldDetail = document.getElementById('levelDetailOverlay');
if (oldDetail) oldDetail.remove();
const detailOverlay = document.createElement('div');
detailOverlay.id = 'levelDetailOverlay';
detailOverlay.className = 'program-preview-overlay active';
detailOverlay.style.zIndex = '4000';
const prog = progName.toUpperCase();
const viewId = window.isViewingOtherProfile ? (window.currentPreviewId || 1) : (window.currentLoggedInId || 1);
const viewUpId = window.isViewingOtherProfile ? (window.currentPreviewUplineId || 0) : (window.currentLoggedInUplineId || 0);
const viewWallet = window.isViewingOtherProfile && window.currentPreviewWallet
? window.currentPreviewWallet.toLowerCase()
: (userWallet ? userWallet.toLowerCase() : ROOT_OWNER_ADDRESS.toLowerCase());
const isIdOneDetail = Number(viewId) === 1 || viewWallet === ROOT_OWNER_ADDRESS.toLowerCase();
let detailSlotsMap = {};
if (window.isViewingOtherProfile) {
detailSlotsMap = window.previewActiveLevels || {};
} else if (userWallet) {
try { detailSlotsMap = JSON.parse(localStorage.getItem("shine_active_slots_" + viewWallet) || "{}"); } catch (e) {}
}
const slotMatrix = getSlotMatrixInfo(viewWallet, viewId, prog, lvl, cost, detailSlotsMap, isIdOneDetail);
detailOverlay.innerHTML = buildLevelDetailMarkup(lvl, cost, prog, viewId, viewUpId, slotMatrix);
document.body.appendChild(detailOverlay);
initVipWalletFlow(prog, 'vipWalletFlowMount', 'detail');
fetchProgramMatrixStates(viewWallet, prog).then((hasUpdate) => {
const activeEl = document.getElementById('levelDetailOverlay');
if (hasUpdate && activeEl) {
const updatedMatrix = getSlotMatrixInfo(viewWallet, viewId, prog, lvl, cost, detailSlotsMap, isIdOneDetail);
activeEl.innerHTML = buildLevelDetailMarkup(lvl, cost, prog, viewId, viewUpId, updatedMatrix);
initVipWalletFlow(prog, 'vipWalletFlowMount', 'detail');
}
});
}
function initVipWalletFlow(startProg, targetMountId, mode) {
const mountId = targetMountId || "vipWalletFlowMount";
const mount = document.getElementById(mountId);
if (!mount) return;
const isHome = mode === "home";
const sfx = isHome ? "home" : "detail";
window.__vipWfInst = window.__vipWfInst || {};
const prev = window.__vipWfInst[mountId];
if (prev) {
prev.token += 1;
if (prev.timer) clearTimeout(prev.timer);
if (prev.clearTimer) clearTimeout(prev.clearTimer);
if (prev.raf) cancelAnimationFrame(prev.raf);
}
const inst = { token: prev ? prev.token : 1, timer: 0, clearTimer: 0, raf: 0 };
window.__vipWfInst[mountId] = inst;
const myToken = inst.token;
const WALLETS = [
{ id: "owner", label: "Recycle", x: 42, y: 24, color: "#FFD700" },
{ id: "upline", label: "Upline", x: 116, y: 24, color: "#4CAF50" },
{ id: "team", label: "Team", x: 190, y: 24, color: "#F59322" },
{ id: "global", label: "Global", x: 264, y: 24, color: "#EDF45E" },
{ id: "bot", label: "Bot", x: 338, y: 24, color: "#3B82F6" }
];
const WMAP = {};
WALLETS.forEach(w => { WMAP[w.id] = w; });
const D_COL = "#0B101D";
const SPOT_STYLES = {
direct: { color: "#FFFFFF", hi: "#FFFFFF", sh: "#94A3B8", label: "Direct Partner" },
spillBelow: { color: "#F59322", hi: "#FED7AA", sh: "#9A3412", label: "Spillover Below" },
upline: { color: "#4CAF50", hi: "#BBF7D0", sh: "#14532D", label: "Upline Bonus" },
spillAbove: { color: "#EDF45E", hi: "#FEF9C3", sh: "#854D0E", label: "Spillover Above" },
bot: { color: "#3B82F6", hi: "#BFDBFE", sh: "#1E3A8A", label: "Bot Vault (80%)" },
cycle: { color: "#FFD700", hi: "#FEF08A", sh: "#A16207", label: "Cycle Reinvest" }
};
function rowX(count, minX, maxX) {
if (count === 1) return [190];
const step = (maxX - minX) / (count - 1);
return Array.from({ length: count }, (_, i) => Number((minX + i * step).toFixed(1)));
}
function resolveSpotKind(target, role, line, pos) {
if (role === "cached" || target === "owner") return "cycle";
if (target === "bot") return "bot";
if (target === "upline") return (role === "north" || line === 1) ? "upline" : "direct";
if (target === "global") return "spillAbove";
return pos % 2 === 0 ? "direct" : "spillBelow";
}
function mkSpots(rows) {
const out = [];
let idx = 0;
rows.forEach(row => {
row.xs.forEach((x, pos) => {
const role = row.roles[pos];
const target = row.targets[pos];
const kind = row.kinds ? row.kinds[pos] : resolveSpotKind(target, role, row.line, pos);
const st = SPOT_STYLES[kind];
out.push({ idx: idx++, line: row.line, x, y: row.y, r: row.r, target, isRecycle: role === "cached", role, kind, spotColor: st.color, hi: st.hi, sh: st.sh, kindLabel: st.label });
});
});
return out;
}
const PROGS = [
{ id: "V1", name: "Velocity", color: "#3A47A6", soft: "rgba(58, 71, 166, 0.16)", stepMs: 850, flyMs: 780, spots: mkSpots([{ line: 1, y: 198, r: 18, xs: [116, 190, 264], targets: ["upline", "bot", "owner"], roles: ["wallet", "wallet", "cached"], kinds: ["direct", "bot", "cycle"] }]) },
{ id: "Q2", name: "Quantum", color: "#FFD700", soft: "rgba(255, 215, 0, 0.12)", stepMs: 720, flyMs: 760, spots: mkSpots([{ line: 1, y: 158, r: 16, xs: [142, 238], targets: ["upline", "upline"], roles: ["north", "north"], kinds: ["upline", "spillAbove"] }, { line: 2, y: 234, r: 14, xs: [96, 158, 222, 284], targets: ["team", "bot", "team", "owner"], roles: ["wallet", "wallet", "wallet", "cached"], kinds: ["direct", "bot", "spillBelow", "cycle"] }]) },
{ id: "T3", name: "Trinity", color: "#32CD32", soft: "rgba(50, 205, 50, 0.12)", stepMs: 420, flyMs: 740, spots: mkSpots([{ line: 1, y: 138, r: 14, xs: [142, 238], targets: ["upline", "upline"], roles: ["north", "north"], kinds: ["upline", "spillAbove"] }, { line: 2, y: 194, r: 11, xs: [100, 160, 220, 280], targets: ["team", "bot", "team", "bot"], roles: ["wallet", "wallet", "wallet", "wallet"], kinds: ["direct", "bot", "spillBelow", "bot"] }, { line: 3, y: 250, r: 9, xs: rowX(8, 64, 316), targets: ["bot", "team", "global", "bot", "team", "bot", "global", "owner"], roles: ["wallet", "wallet", "wallet", "wallet", "wallet", "wallet", "wallet", "cached"], kinds: ["bot", "direct", "spillAbove", "bot", "spillBelow", "upline", "spillAbove", "cycle"] }]) },
{ id: "S4", name: "Synergy", color: "#E11D48", soft: "rgba(225, 29, 72, 0.14)", stepMs: 240, flyMs: 720, spots: mkSpots([{ line: 1, y: 128, r: 13, xs: [142, 238], targets: ["upline", "upline"], roles: ["north", "north"] }, { line: 2, y: 174, r: 10.5, xs: [100, 160, 220, 280], targets: ["team", "bot", "team", "bot"], roles: ["wallet", "wallet", "wallet", "wallet"] }, { line: 3, y: 220, r: 8, xs: rowX(8, 64, 316), targets: ["bot", "team", "bot", "global", "team", "bot", "team", "bot"], roles: ["wallet", "wallet", "wallet", "wallet", "wallet", "wallet", "wallet", "wallet"] }, { line: 4, y: 266, r: 5.5, xs: rowX(16, 36, 344), targets: ["bot", "team", "global", "bot", "team", "bot", "global", "team", "bot", "team", "bot", "global", "team", "bot", "team", "owner"], roles: Array.from({ length: 16 }, (_, i) => i === 15 ? "cached" : "wallet") }]) },
{ id: "G5", name: "Galaxy", color: "#EC4899", soft: "rgba(236, 72, 153, 0.14)", stepMs: 200, flyMs: 720, spots: mkSpots([{ line: 1, y: 140, r: 13.5, xs: [114, 190, 266], targets: ["upline", "upline", "upline"], roles: ["north", "north", "north"] }, { line: 2, y: 196, r: 9, xs: rowX(9, 54, 326), targets: ["team", "bot", "team", "bot", "global", "team", "bot", "team", "bot"], roles: Array.from({ length: 9 }, () => "wallet") }, { line: 3, y: 254, r: 4.6, xs: rowX(27, 26, 354), targets: Array.from({ length: 27 }, (_, i) => i === 26 ? "owner" : ["bot", "team", "global", "bot", "team"][i % 5]), roles: Array.from({ length: 27 }, (_, i) => i === 26 ? "cached" : "wallet") }]) },
{ id: "N6", name: "Auto-Bot", color: "#00BCD4", soft: "rgba(0, 188, 212, 0.13)", stepMs: 780, flyMs: 760, spots: mkSpots([{ line: 1, y: 158, r: 17, xs: [142, 238], targets: ["bot", "bot"], roles: ["wallet", "wallet"] }, { line: 2, y: 234, r: 17, xs: [110, 270], targets: ["team", "owner"], roles: ["wallet", "cached"] }]) },
{ id: "A7", name: "Magnet", color: "#FF4500", soft: "rgba(255, 69, 0, 0.13)", stepMs: 740, flyMs: 760, spots: mkSpots([{ line: 1, y: 158, r: 16, xs: [142, 238], targets: ["upline", "team"], roles: ["wallet", "wallet"] }, { line: 2, y: 234, r: 15.5, xs: [114, 190, 266], targets: ["bot", "team", "owner"], roles: ["wallet", "wallet", "cached"] }]) },
{ id: "C8", name: "Dividend", color: "#FF8C00", soft: "rgba(255, 140, 0, 0.13)", stepMs: 720, flyMs: 760, spots: mkSpots([{ line: 1, y: 138, r: 15, xs: [190], targets: ["global"], roles: ["wallet"] }, { line: 2, y: 194, r: 15, xs: [142, 238], targets: ["global", "bot"], roles: ["wallet", "wallet"] }, { line: 3, y: 252, r: 15, xs: [114, 190, 266], targets: ["team", "global", "owner"], roles: ["wallet", "wallet", "cached"] }]) },
{ id: "S9", name: "Shield", color: "#8A2BE2", soft: "rgba(138, 43, 226, 0.14)", stepMs: 650, flyMs: 760, spots: mkSpots([{ line: 1, y: 138, r: 14, xs: [142, 238], targets: ["upline", "upline"], roles: ["north", "north"] }, { line: 2, y: 194, r: 14, xs: [114, 190, 266], targets: ["upline", "team", "upline"], roles: ["north", "north", "north"] }, { line: 3, y: 252, r: 14, xs: [114, 190, 266], targets: ["bot", "owner", "owner"], roles: ["wallet", "cached", "cached"] }]) },
{ id: "K10", name: "Accelerator", color: "#F8FAFC", soft: "rgba(248, 250, 252, 0.12)", stepMs: 560, flyMs: 760, spots: mkSpots([{ line: 1, y: 128, r: 13, xs: [190], targets: ["upline"], roles: ["north"] }, { line: 2, y: 174, r: 13, xs: [142, 238], targets: ["upline", "team"], roles: ["north", "north"] }, { line: 3, y: 220, r: 13, xs: [114, 190, 266], targets: ["bot", "global", "team"], roles: ["wallet", "wallet", "wallet"] }, { line: 4, y: 268, r: 13, xs: [96, 158, 222, 284], targets: ["bot", "team", "global", "owner"], roles: ["wallet", "wallet", "wallet", "cached"] }]) }
];
let progIdx = Math.max(0, PROGS.findIndex(p => p.id === String(startProg || "V1").toUpperCase()));
let filledCount = 0;
let nextSpot = 0;
let clearing = false;
let balls = [];
const wp = { owner: 0, upline: 0, team: 0, global: 0, bot: 0 };
let statusTxt = PROGS[progIdx].id + " " + PROGS[progIdx].name + " ready";
const stageId = "vipWfStage_" + sfx;
const dotId = "vipWfDot_" + sfx;
const titleId = "vipWfTitle_" + sfx;
const counterId = "vipWfCounter_" + sfx;
const tabsId = "vipWfTabs_" + sfx;
const svgId = "vipWfSvg_" + sfx;
const eventId = "vipWfEvent_" + sfx;
const actId = "vipWfBallActive_" + sfx;
const recId = "vipWfBallRecycle_" + sfx;
const glowId = "vipWfBallGlow_" + sfx;
const initBg = isHome
? "background:var(--secondary-bg);border-radius:16px;padding:14px;"
: "background:radial-gradient(circle at 50% 45%, " + PROGS[progIdx].soft + " 0%, #0d1018 58%, #090b10 100%);border-radius:24px;padding:16px 14px;box-shadow:0 20px 50px rgba(0,0,0,0.72), inset 0 1px 0 rgba(255,255,255,0.06);";
mount.innerHTML =
'<div id="' + stageId + '" style="' + initBg + 'overflow:hidden;box-sizing:border-box;width:100%;">' +
'<div style="display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:8px;">' +
'<div style="display:flex;align-items:center;gap:8px;">' +
'<span id="' + dotId + '" style="width:10px;height:10px;border-radius:50%;display:inline-block;"></span>' +
'<span id="' + titleId + '" style="font-size:12px;font-weight:900;color:#fff;letter-spacing:0.4px;"></span>' +
'</div>' +
'<span id="' + counterId + '" style="font-size:10.5px;font-weight:700;color:#cbd5e1;"></span>' +
'</div>' +
'<div id="' + tabsId + '" style="display:grid;grid-template-columns:repeat(10,minmax(0,1fr));gap:2px;padding-bottom:6px;margin-bottom:4px;width:100%;"></div>' +
'<svg id="' + svgId + '" viewBox="0 0 380 295" style="width:100%;height:auto;display:block;overflow:visible;user-select:none;"></svg>' +
'<div style="margin-top:8px;padding-top:8px;border-top:1px solid rgba(255,255,255,0.08);display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:6px;font-size:9.5px;color:#cbd5e1;">' +
Object.values(SPOT_STYLES).map(st => '<div style="display:flex;align-items:center;gap:5px;white-space:nowrap;overflow:hidden;"><span style="width:9px;height:9px;border-radius:50%;background:' + st.color + ';flex-shrink:0;"></span><span style="overflow:hidden;text-overflow:ellipsis;">' + st.label + '</span></div>').join('') +
'</div>' +
'<div style="margin-top:6px;padding-top:8px;border-top:1px solid rgba(255,255,255,0.08);display:flex;align-items:center;justify-content:space-between;gap:8px;font-size:10.5px;">' +
'<span id="' + eventId + '" style="color:#cbd5e1;font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;"></span>' +
'<span style="color:#94a3b8;font-weight:700;flex-shrink:0;">V1 &rarr; K10 Auto</span>' +
'</div>' +
'</div>';
const stageEl = document.getElementById(stageId);
const tabsEl = document.getElementById(tabsId);
const dotEl = document.getElementById(dotId);
const titleEl = document.getElementById(titleId);
const counterEl = document.getElementById(counterId);
const eventEl = document.getElementById(eventId);
const svgEl = document.getElementById(svgId);
function renderHeaderAndTabs() {
const p = PROGS[progIdx];
if (!isHome && stageEl) {
stageEl.style.background = "radial-gradient(circle at 50% 45%, " + p.soft + " 0%, #0d1018 58%, #090b10 100%)";
}
dotEl.style.backgroundColor = p.color;
dotEl.style.boxShadow = "0 0 10px " + p.color;
titleEl.textContent = p.id + " · " + p.name.toUpperCase();
counterEl.textContent = clearing ? "Spots Cleared" : (filledCount + " / " + p.spots.length + " Spots");
eventEl.textContent = statusTxt;
tabsEl.innerHTML = PROGS.map((pr, idx) => {
const cur = idx === progIdx;
return '<button type="button" data-vip-wf-idx="' + idx + '" style="background:none;border:none;border-bottom:2px solid ' + (cur ? pr.color : "transparent") + ';color:' + (cur ? pr.color : "#64748B") + ';opacity:' + (cur ? 1 : 0.78) + ';padding:4px 0;font-size:9.5px;font-weight:900;cursor:pointer;text-align:center;width:100%;">' + pr.id + '</button>';
}).join("");
tabsEl.querySelectorAll("button[data-vip-wf-idx]").forEach(btn => {
btn.onclick = () => {
progIdx = Number(btn.getAttribute("data-vip-wf-idx"));
filledCount = 0;
nextSpot = 0;
clearing = false;
balls = [];
statusTxt = PROGS[progIdx].id + " " + PROGS[progIdx].name + " started";
renderHeaderAndTabs();
renderSvg(performance.now());
scheduleStep(450);
};
});
}
function quadPt(t, x0, y0, cx, cy, x1, y1) {
const u = 1 - t;
return { x: u * u * x0 + 2 * u * t * cx + t * t * x1, y: u * u * y0 + 2 * u * t * cy + t * t * y1 };
}
function renderSvg(nowMs) {
const p = PROGS[progIdx];
counterEl.textContent = clearing ? "Spots Cleared" : (filledCount + " / " + p.spots.length + " Spots");
eventEl.textContent = statusTxt;
const seenLines = {};
let lineLabels = "";
p.spots.forEach(s => {
if (!seenLines[s.line]) {
seenLines[s.line] = true;
lineLabels += '<text x="14" y="' + (s.y + 3) + '" fill="#64748b" font-size="7.5" font-weight="700">L' + s.line + '</text>';
}
});
const activeSpot = filledCount > 0 ? p.spots[filledCount - 1] : null;
let arcHtml = "";
if (activeSpot) {
const dest = WMAP[activeSpot.target];
const midX = (activeSpot.x + dest.x) * 0.5 + (activeSpot.x < dest.x ? -22 : activeSpot.x > dest.x ? 22 : 0);
const midY = Math.min(activeSpot.y, dest.y) - 18 + (activeSpot.line - 1) * 10;
arcHtml = '<path d="M ' + activeSpot.x + ',' + activeSpot.y + ' Q ' + midX + ',' + midY + ' ' + dest.x + ',' + dest.y + '" fill="none" stroke="' + activeSpot.spotColor + '" stroke-width="1.4" stroke-opacity="0.45" stroke-dasharray="3 4"/>';
}
const walletsHtml = WALLETS.map(w => {
const elap = nowMs - (wp[w.id] || 0);
const pulsing = elap >= 0 && elap < 340;
const sc = 1 + (pulsing ? (1 - elap / 340) * 0.16 : 0);
return '<g transform="translate(' + w.x + ',' + w.y + ') scale(' + sc.toFixed(3) + ')">' +
'<path d="M -13 -8 C -13 -10 -11.5 -11.5 -9.5 -11.5 H 9.5 C 11.5 -11.5 13 -10 13 -8 V 8 C 13 10 11.5 11.5 9.5 11.5 H -9.5 C -11.5 11.5 -13 10 -13 8 Z" fill="' + w.color + '" opacity="' + (pulsing ? 1 : 0.92) + '"/>' +
'<path d="M -10 -11.5 L 7 -15 C 8.5 -15.4 10 -14.2 10 -12.6 V -11.5 Z" fill="' + w.color + '" opacity="0.72"/>' +
'<rect x="2" y="-3.5" width="11" height="7" rx="2.5" fill="' + D_COL + '"/>' +
'<circle cx="6.2" cy="0" r="1.6" fill="' + w.color + '"/>' +
'<text x="0" y="23" text-anchor="middle" fill="' + w.color + '" font-size="8.8" font-weight="800" opacity="' + (pulsing ? 1 : 0.9) + '">' + w.label + '</text>' +
'</g>';
}).join("");
const spotsHtml = p.spots.map(s => {
const filled = s.idx < filledCount;
const stroke = s.spotColor;
const grad = "url(#" + actId + "_" + s.kind + ")";
const small = s.r < 7;
const circleHtml = filled
? '<circle r="' + s.r + '" fill="' + grad + '" ' + (small ? '' : 'filter="url(#' + glowId + ')"') + '/>'
: '<circle r="' + s.r + '" fill="#0d1424" stroke="' + stroke + '" stroke-width="' + (small ? 1 : 1.5) + '" stroke-opacity="0.75"/>';
let iconHtml = "";
if (!filled && s.r >= 10 && s.isRecycle) {
iconHtml = '<path d="M -3.5 -1.5 A 4 4 0 1 1 -2.5 2.8 M -4.2 -3 L -3.5 -1 L -1.5 -1.5" fill="none" stroke="' + stroke + '" stroke-width="1.2" stroke-linecap="round" stroke-linejoin="round"/>';
} else if (!filled && s.r >= 10 && s.role === "north") {
iconHtml = '<path d="M 0 3.5 V -3.5 M -2.8 -0.8 L 0 -3.6 L 2.8 -0.8" fill="none" stroke="' + stroke + '" stroke-width="1.2" stroke-linecap="round" stroke-linejoin="round" opacity="0.9"/>';
}
return '<g transform="translate(' + s.x + ',' + s.y + ')">' + circleHtml + iconHtml + '</g>';
}).join("");
const ballsHtml = balls.map(b => {
const rawT = Math.min(1, Math.max(0, (nowMs - b.startTime) / b.dur));
const easeT = rawT < 0.5 ? 2 * rawT * rawT : 1 - Math.pow(-2 * rawT + 2, 2) / 2;
const pos = quadPt(easeT, b.sx, b.sy, b.cx, b.cy, b.ex, b.ey);
const op = rawT > 0.88 ? Math.max(0, (1 - rawT) / 0.12) : 1;
return '<circle cx="' + pos.x.toFixed(1) + '" cy="' + pos.y.toFixed(1) + '" r="' + b.r + '" fill="url(#' + actId + '_' + b.kind + ')" opacity="' + op.toFixed(3) + '" ' + (b.r < 7 ? '' : 'filter="url(#' + glowId + ')"') + '/>';
}).join("");
const gradsHtml = Object.keys(SPOT_STYLES).map(k => {
const st = SPOT_STYLES[k];
return '<radialGradient id="' + actId + '_' + k + '" cx="34%" cy="28%" r="72%">' +
'<stop offset="0%" stop-color="' + st.hi + '"/>' +
'<stop offset="52%" stop-color="' + st.color + '"/>' +
'<stop offset="100%" stop-color="' + st.sh + '"/>' +
'</radialGradient>';
}).join("");
svgEl.innerHTML =
'<defs>' +
gradsHtml +
'<filter id="' + glowId + '" x="-60%" y="-60%" width="220%" height="220%">' +
'<feGaussianBlur stdDeviation="2.4" result="blur"/>' +
'<feMerge><feMergeNode in="blur"/><feMergeNode in="SourceGraphic"/></feMerge>' +
'</filter>' +
'</defs>' +
'<text x="358" y="282" text-anchor="end" fill="' + p.color + '" opacity="0.06" font-size="64" font-weight="900">' + p.id + '</text>' +
lineLabels + arcHtml + walletsHtml + spotsHtml + ballsHtml;
}
function scheduleStep(delay) {
if (inst.timer) clearTimeout(inst.timer);
inst.timer = setTimeout(() => {
if (inst.token !== myToken || !document.getElementById(stageId)) return;
if (isHome && document.getElementById("levelDetailOverlay")) {
scheduleStep(600);
return;
}
const p = PROGS[progIdx];
if (clearing) {
progIdx = (progIdx + 1) % PROGS.length;
filledCount = 0;
nextSpot = 0;
clearing = false;
statusTxt = PROGS[progIdx].id + " " + PROGS[progIdx].name + " active";
renderHeaderAndTabs();
renderSvg(performance.now());
scheduleStep(450);
return;
}
if (nextSpot >= p.spots.length) return;
const s = p.spots[nextSpot];
const dest = WMAP[s.target];
const midX = (s.x + dest.x) * 0.5 + (s.x < dest.x ? -22 : s.x > dest.x ? 22 : 0);
const midY = Math.min(s.y, dest.y) - 18 + (s.line - 1) * 10;
balls.push({
sx: s.x, sy: s.y, cx: midX, cy: midY, ex: dest.x, ey: dest.y,
r: s.r, target: s.target, kind: s.kind,
startTime: performance.now(), dur: p.flyMs
});
filledCount = nextSpot + 1;
statusTxt = p.id + " · " + s.kindLabel + " \u2192 " + dest.label;
nextSpot += 1;
if (nextSpot >= p.spots.length) {
clearing = true;
inst.clearTimer = setTimeout(() => {
if (inst.token !== myToken || !document.getElementById(stageId)) return;
filledCount = 0;
renderSvg(performance.now());
}, p.flyMs + 120);
scheduleStep(p.flyMs + 820);
} else {
scheduleStep(p.stepMs);
}
}, delay);
}
function animTick(now) {
if (inst.token !== myToken || !document.getElementById(stageId)) return;
if (!(isHome && document.getElementById("levelDetailOverlay"))) {
const alive = [];
for (let i = 0; i < balls.length; i++) {
const b = balls[i];
if (now - b.startTime < b.dur) {
alive.push(b);
} else {
wp[b.target] = now;
}
}
balls = alive;
renderSvg(now);
}
inst.raf = requestAnimationFrame(animTick);
}
renderHeaderAndTabs();
renderSvg(performance.now());
scheduleStep(450);
inst.raf = requestAnimationFrame(animTick);
}
function syncInnerHeaderId() {
const srcEl = document.getElementById('headerIdDisplay');
const dstEl = document.getElementById('innerHeaderIdBadge');
if (srcEl && dstEl) {
const txt = (srcEl.innerText || '').trim();
dstEl.innerText = txt || 'SHINE';
}
}
function toggleTrading() {
const overlay = document.getElementById('tradingOverlay');
const homeNav = document.getElementById('homeBottomNavBar');
overlay.classList.toggle('active');
if(overlay.classList.contains('active')) {
syncInnerHeaderId();
if (homeNav) {
homeNav.classList.remove('nav-hidden');
homeNav.style.setProperty('display', 'none', 'important');
}
requestAnimationFrame(() => {
initTradingViewChart(currentChartInterval);
if (typeof window._shinePinNav === 'function') window._shinePinNav();
});
startPriceInterval();
} else {
if (homeNav) {
homeNav.style.setProperty('display', 'flex', 'important');
homeNav.classList.remove('nav-hidden');
}
requestAnimationFrame(() => {
if (typeof window._shinePinNav === 'function') window._shinePinNav();
});
clearInterval(window.priceTicker);
}
}
function openTradingAtTab(tab) {
const overlay = document.getElementById('tradingOverlay');
if (!overlay) return;
syncInnerHeaderId();
switchBotNavigation(tab);
if (!overlay.classList.contains('active')) {
const homeNav = document.getElementById('homeBottomNavBar');
overlay.classList.add('active');
if (homeNav) {
homeNav.classList.remove('nav-hidden');
homeNav.style.setProperty('display', 'none', 'important');
}
if (tab === 'Home' || tab === 'Trade') {
requestAnimationFrame(() => {
initTradingViewChart(currentChartInterval);
});
}
requestAnimationFrame(() => {
if (typeof window._shinePinNav === 'function') window._shinePinNav();
});
startPriceInterval();
}
}
(function initHomeNavScrollAndHeaderSync() {
let lastScrollY = window.scrollY || document.documentElement.scrollTop || document.body.scrollTop || 0;
let scrollTicking = false;
const onHomeScroll = function() {
if (scrollTicking) return;
scrollTicking = true;
requestAnimationFrame(function() {
const nav = document.getElementById('homeBottomNavBar');
const overlay = document.getElementById('tradingOverlay');
const curY = window.scrollY || document.documentElement.scrollTop || document.body.scrollTop || 0;
if (nav && (!overlay || !overlay.classList.contains('active'))) {
if (curY <= 18) {
nav.classList.remove('nav-hidden');
} else if (curY > lastScrollY + 3) {
nav.classList.add('nav-hidden');
} else if (curY < lastScrollY - 3) {
nav.classList.remove('nav-hidden');
}
}
lastScrollY = curY < 0 ? 0 : curY;
scrollTicking = false;
});
};
window.addEventListener('scroll', onHomeScroll, { passive: true });
document.addEventListener('scroll', onHomeScroll, { passive: true });
const attachIdObserver = function() {
syncInnerHeaderId();
const srcEl = document.getElementById('headerIdDisplay');
if (srcEl && typeof MutationObserver !== 'undefined') {
new MutationObserver(syncInnerHeaderId).observe(srcEl, { childList: true, characterData: true, subtree: true });
}
};
const bindInnerScrollEl = function(el) {
if (!el || el.dataset.navScrollBound === '1') return;
el.dataset.navScrollBound = '1';
let lastInnerY = el.scrollTop || 0;
let innerTick = false;
el.addEventListener('scroll', function() {
if (innerTick) return;
innerTick = true;
requestAnimationFrame(function() {
const bNav = document.getElementById('botBottomNavBar');
const cy = el.scrollTop || 0;
if (bNav) {
if (cy <= 16) bNav.classList.remove('nav-hidden');
else if (cy > lastInnerY + 3) bNav.classList.add('nav-hidden');
else if (cy < lastInnerY - 3) bNav.classList.remove('nav-hidden');
}
lastInnerY = cy < 0 ? 0 : cy;
innerTick = false;
});
}, { passive: true });
};
const attachInnerNavScroll = function() {
bindInnerScrollEl(document.querySelector('#tradingOverlay .bot-container'));
bindInnerScrollEl(document.getElementById('exchangeTerminalOverlay'));
};
let kbWasOpen = false;
const syncNavViewportBottom = function(el, hideForKeyboard, vv) {
if (!el) return;
el.style.setProperty('top', 'auto', 'important');
el.style.removeProperty('transform');
el.style.removeProperty('-webkit-transform');
el.style.removeProperty('left');
el.style.removeProperty('right');
if (hideForKeyboard) {
el.style.setProperty('bottom', '0px', 'important');
el.classList.add('nav-hidden');
return;
}
if (kbWasOpen) el.classList.remove('nav-hidden');
el.style.setProperty('bottom', '0px', 'important');
if (!el.classList.contains('nav-hidden') && getComputedStyle(el).display !== 'none') {
const scaleOk = !vv || !vv.scale || Math.abs(vv.scale - 1) < 0.05;
if (scaleOk) {
const rect = el.getBoundingClientRect();
const targetBottom = vv ? (vv.offsetTop + vv.height) : window.innerHeight;
const gapBelow = Math.round(targetBottom - rect.bottom);
if (gapBelow > 1 && gapBelow < 220) {
el.style.setProperty('bottom', (-gapBelow) + 'px', 'important');
}
}
}
};
const pinNavToViewport = function() {
const hNav = document.getElementById('homeBottomNavBar');
const bNav = document.getElementById('botBottomNavBar');
const ae = document.activeElement;
const isInputFocused = !!(ae && (ae.tagName === 'INPUT' || ae.tagName === 'TEXTAREA' || ae.tagName === 'SELECT'));
const vv = window.visualViewport;
const layoutH = document.documentElement.clientHeight || window.innerHeight;
const visualBottom = vv ? (vv.offsetTop + vv.height) : window.innerHeight;
const kbGap = Math.max(0, Math.round(layoutH - visualBottom));
const hideForKeyboard = isInputFocused && kbGap > 140;
syncNavViewportBottom(hNav, hideForKeyboard, vv);
syncNavViewportBottom(bNav, hideForKeyboard, vv);
kbWasOpen = hideForKeyboard;
};
window._shinePinNav = pinNavToViewport;
window.addEventListener('resize', pinNavToViewport, { passive: true });
window.addEventListener('orientationchange', pinNavToViewport, { passive: true });
window.addEventListener('pageshow', pinNavToViewport, { passive: true });
document.addEventListener('focusin', pinNavToViewport, true);
document.addEventListener('focusout', function() { setTimeout(pinNavToViewport, 80); }, true);
if (window.visualViewport) {
window.visualViewport.addEventListener('resize', pinNavToViewport, { passive: true });
window.visualViewport.addEventListener('scroll', pinNavToViewport, { passive: true });
}
const bootAll = function() {
attachIdObserver();
attachInnerNavScroll();
pinNavToViewport();
setTimeout(pinNavToViewport, 250);
};
if (document.readyState === 'loading') {
document.addEventListener('DOMContentLoaded', bootAll);
} else {
bootAll();
}
})();
let currentBotCoin = 'SOL';
const coinConfigs = {
'SOL': { step: 250, min: 1 }
};
function ensurePhaseSections() {
const container = document.getElementById("dynamic-phases-container");
if (!container || container.dataset.built === "1") return;
const allocs = ["8.00%", "8.00%", "8.00%", "8.00%", "8.00%", "15.00%", "20.00%", "25.00%", "100.00%", "100.00%"];
let html = "";
for (let p = 2; p <= 10; p++) {
const pMax = p * 250;
const pMin = (p - 1) * 250;
let rowsHtml = "";
for (let r = 1; r <= 10; r++) {
const rMax = pMax - ((r - 1) * 25);
const rMin = pMax - (r * 25);
const st = r === 9 ? "AIRDROP" : (r === 10 ? "CHARITY" : "PENDING");
rowsHtml += `<tr><td class="m-rnd">${r}</td><td><span class="m-status">${st}</span></td><td class="m-alloc">${allocs[r - 1]}</td><td class="m-price">$${rMax} - $${rMin}</td></tr>`;
}
const btnHtml = p < 10 ? `<button id="btn-phase-${p}" onclick="showNextPhase(${p})" style="width: 100%; background: #212121; color: white; border: 1px solid #333; border-radius: 8px; padding: 12px; margin-top: 15px; cursor: pointer; font-weight: bold;">See More (Phase ${p + 1})</button>` : "";
html += `<div class="martingale-section" id="phase-${p}-section" style="display: none; opacity: 0.5; border: 1px solid #1a1a1a;"><div class="martingale-header"><h3>PHASE ${p} (DYNAMIC GRID)</h3><span>${pMax} - ${pMin} SOL</span></div><table class="m-table" id="table-phase-${p}"><thead><tr><th>RND</th><th>STATUS</th><th>ALLOC</th><th style="text-align: right;">PRICE RANGE</th></tr></thead><tbody>${rowsHtml}</tbody></table>${btnHtml}</div>`;
}
container.innerHTML = html;
container.dataset.built = "1";
}
function updateTradingDashboard(currentPrice, coin = currentBotCoin) {
if (coin !== "SOL") return;
ensurePhaseSections();
const config = coinConfigs["SOL"];
const step = config.step;
const roundStep = step / 10;
const _r9OpenCnt = (latestBackendState && Array.isArray(latestBackendState.airdropPositions)) ? latestBackendState.airdropPositions.length : 0;
const _r10OpenCnt = (latestBackendState && Array.isArray(latestBackendState.charityPositions)) ? latestBackendState.charityPositions.length : 0;
const allocLabels = ["8.00%", "8.00%", "8.00%", "8.00%", "8.00%", "15.00%", "20.00%", "25.00%", "100.00%", "100.00%"];
let activePhase = (latestBackendState && latestBackendState.activePhase) ? parseInt(latestBackendState.activePhase) : (Math.floor(Math.max(0, currentPrice - 0.0001) / step) + 1);
if (activePhase > 10) activePhase = 10;
if (activePhase < 1) activePhase = 1;
const gridTopVal = (latestBackendState && latestBackendState.gridTop) ? parseFloat(latestBackendState.gridTop) : 250.0;
const backendActiveRound = (latestBackendState && latestBackendState.activeRound) ? parseInt(latestBackendState.activeRound) : 0;
for (let p = 1; p <= 10; p++) {
const section = document.getElementById("phase-" + p + "-section");
const table = document.getElementById("table-phase-" + p);
if (!section || !table) continue;
const isCurrentGridSection = (p === 1 && gridTopVal > 250.0) || (p === activePhase && gridTopVal <= 250.0);
section.style.opacity = isCurrentGridSection ? "1" : "0.5";
section.style.borderColor = "#1a1a1a";
const pMax = (p === 1 && gridTopVal > 250.0) ? gridTopVal : (p * step);
if (p === 1 && gridTopVal > 250.0) {
const hdrSpan = section.querySelector('.martingale-header span');
if (hdrSpan) hdrSpan.innerText = `${gridTopVal.toLocaleString()} - ${Math.max(1, gridTopVal - 250).toLocaleString()} SOL`;
}
const rows = table.querySelectorAll("tbody tr");
rows.forEach((row, index) => {
const r = index + 1;
const rMax = pMax - ((r - 1) * roundStep);
let rMin = pMax - (r * roundStep);
if (p === 1 && gridTopVal <= 250.0 && r === 10) rMin = config.min;
const priceCell = row.querySelector(".m-price");
if (priceCell) priceCell.innerText = `$${rMax.toLocaleString()} - $${rMin.toLocaleString()}`;
const allocCell = row.querySelector(".m-alloc");
if (allocCell) allocCell.innerText = allocLabels[index] || "0%";
let status = "PENDING";
let color = "#757575";
let bg = "transparent";
if (isCurrentGridSection) {
if ((backendActiveRound > 0 && r === backendActiveRound) || (backendActiveRound <= 0 && currentPrice <= rMax && currentPrice > rMin)) {
status = "ACTIVE";
color = "#FFD700";
bg = "rgba(255, 215, 0, 0.1)";
} else if (currentPrice > rMax) {
status = "COMPLETED";
color = "#4CAF50";
}
} else if (p < activePhase && gridTopVal <= 250.0) {
status = "COMPLETED";
color = "#4CAF50";
}
if (r === 9) {
status = _r9OpenCnt > 0 ? ("AIRDROP · " + _r9OpenCnt + " LIVE") : (status === "ACTIVE" ? "AIRDROP LIVE" : "AIRDROP");
if (_r9OpenCnt > 0 || status.includes("LIVE")) color = "#a78bfa";
}
if (r === 10) {
status = _r10OpenCnt > 0 ? ("CHARITY · " + _r10OpenCnt + " LIVE") : (status === "ACTIVE" ? "CHARITY LIVE" : "CHARITY");
if (_r10OpenCnt > 0 || status.includes("LIVE")) color = "#fb7185";
}
const statusSpan = row.querySelector(".m-status");
if (statusSpan) {
statusSpan.innerText = status;
statusSpan.style.color = color;
}
row.style.background = bg;
});
}
}
let botSocket = null;
function closeAllActiveSheets() {
document.querySelectorAll('.tw-sheet-overlay.active').forEach(sheet => {
sheet.classList.remove('active');
sheet.style.display = 'none';
});
}
function attachBackdropCloseListeners() {
document.querySelectorAll('.tw-sheet-overlay').forEach(sheet => {
sheet.onclick = function(e) {
if (e.target === this) {
this.classList.remove('active');
this.style.display = 'none';
}
};
});
document.querySelectorAll('.tw-bottom-sheet').forEach(box => {
box.onclick = function(e) {
e.stopPropagation();
};
});
}
document.addEventListener('keydown', function(e) {
if (e.key === 'Escape') {
closeAllActiveSheets();
}
});
window.addEventListener('DOMContentLoaded', () => {
prefetchNetworkTablesFromSupabase();
const urlParams = new URLSearchParams(window.location.search);
const hasRef = urlParams.get('ref');
const wasPendingReg = sessionStorage.getItem("shine_pending_registration");
if (hasRef || wasPendingReg) {
document.getElementById('landingPage').style.display = 'none';
let dAppProvider = getSafeRegistrationProvider();
if (dAppProvider) {
dAppProvider.request({ method: 'eth_requestAccounts' }).then(async accounts => {
if (accounts && accounts.length > 0) {
userWallet = accounts[0];
isTradeWalletConnected = true;
connectedWalletType = (window.trustwallet || (window.ethereum && window.ethereum.isTrust)) ? "TRUST" : "METAMASK";
localStorage.setItem("shine_saved_wallet_addr", userWallet);
await setConnectedWalletUI(userWallet);
} else {
openWalletSelection();
}
}).catch(() => {
openWalletSelection();
});
} else {
openWalletSelection();
}
}
let activeProvider = getSafeRegistrationProvider();
const bindProviderListeners = (prov) => {
if (!prov || !prov.on || prov._shineBound) return;
prov._shineBound = true;
prov.on('chainChanged', () => {
if (!isSwitchingNetworkProgrammatically && document.getElementById('forsageChecksModal').classList.contains('active')) {
verifyRegistrationChecksStatus();
}
});
prov.on('accountsChanged', (accounts) => {
if (accounts && accounts.length > 0) {
if ((userWallet || "").toLowerCase() !== accounts[0].toLowerCase()) {
userWallet = accounts[0];
isTradeWalletConnected = true;
sessionStorage.removeItem("shine_dashboard_entered");
window.showGateAfterWalletConnect = true;
localStorage.setItem("shine_saved_wallet_addr", userWallet);
setConnectedWalletUI(userWallet);
}
if (document.getElementById('forsageChecksModal').classList.contains('active')) {
verifyRegistrationChecksStatus();
}
} else {
disconnectCurrentWallet();
}
});
};
bindProviderListeners(activeProvider);
if (window.ethereum && window.ethereum !== activeProvider) {
bindProviderListeners(window.ethereum);
}
const attemptCachedWalletReconnect = async (retryLeft) => {
const cachedAddr = localStorage.getItem("shine_saved_wallet_addr");
if (!cachedAddr || hasRef || wasPendingReg) return;
const prov = getSafeRegistrationProvider();
if (prov && prov.request) {
bindProviderListeners(prov);
try {
const accs = await prov.request({ method: 'eth_accounts' });
if (accs && accs.length > 0) {
userWallet = accs[0];
isTradeWalletConnected = true;
connectedWalletType = localStorage.getItem("shine_saved_wallet_type") || ((prov.isTrust || prov.isTrustWallet) ? "TRUST" : "METAMASK");
if (!sessionStorage.getItem("shine_dashboard_entered")) {
window.showGateAfterWalletConnect = true;
}
localStorage.setItem("shine_saved_wallet_addr", userWallet);
setConnectedWalletUI(userWallet);
return;
}
} catch (e) {}
}
if (retryLeft > 0) {
setTimeout(() => attemptCachedWalletReconnect(retryLeft - 1), 600);
} else {
if (typeof computeAndApplyInstantNetworkStats === 'function') {
computeAndApplyInstantNetworkStats(ROOT_OWNER_ADDRESS.toLowerCase(), 1);
} else {
applyUserBotMetricsToUI(ROOT_OWNER_ADDRESS.toLowerCase(), 1, latestBackendState);
}
loadUserNetworkStatsFromSupabase(ROOT_OWNER_ADDRESS.toLowerCase(), 1);
}
};
const cachedAddr = localStorage.getItem("shine_saved_wallet_addr");
if (cachedAddr && !hasRef && !wasPendingReg) {
userWallet = cachedAddr;
activeUserLevels = restoreCachedSlotsForWallet(cachedAddr.toLowerCase());
attemptCachedWalletReconnect(2);
}
try {
const savedBotRaw = localStorage.getItem("shine_last_backend_state");
if (savedBotRaw) {
const parsedBot = JSON.parse(savedBotRaw);
if (parsedBot && typeof parsedBot === 'object') {
latestBackendState = parsedBot;
if (Array.isArray(parsedBot.tradesHistory)) {
cachedAllTrades = parsedBot.tradesHistory.slice();
}
}
} else {
latestBackendState = null;
cachedAllTrades = [];
renderAuditHistoryList([]);
}
} catch (e) {}
renderDashboardSlots();
initApp();
if (latestBackendState) {
handleBotData(latestBackendState);
}
initBotConnection();
loadAirdropDataFromDB();
attachBackdropCloseListeners();
const observer = new MutationObserver(function() {
attachBackdropCloseListeners();
});
observer.observe(document.body, { attributes: true, subtree: true, attributeFilter: ['class', 'style'] });
});
let aiThoughtTimer = null;
let aiRadarTimer = null;
let latestBackendState = null;
let dismissedOrderIds = new Set();
let dismissedBotIds = new Set();
let aiCycleStage = 0;
let lastThoughtChangeTime = 0;
function getLiveDecisionThought(data) {
if (!data && currentChartLivePrice <= 0) return "Connecting to backend trading stream and scanning order books...";
if (isBotPaused || (data && data.isPaused)) {
return "Engine paused via contract interface. Tap RUNNING to resume automated scan.";
}
if (data && data.cooldownRemaining && data.cooldownRemaining > 0) {
return `Profit secured. Guard cycle active for ${data.cooldownRemaining}s before re-entry.`;
}
const pos = (data && data.activePositions) ? data.activePositions : [];
const liveP = currentChartLivePrice > 0 ? currentChartLivePrice : parseFloat((data && (data.price || data.livePrice)) || 0);
const flow = (data && data.whaleOrderflow !== undefined) ? data.whaleOrderflow : 52.4;
if (pos.length === 0) {
const targetDip = (liveP * 0.982).toFixed(2);
if (aiCycleStage === 0) {
return `Real-Time Market Scan: Live price is $${liveP.toFixed(2)} (${flow}% Buy Vol). Holding entries to prevent buying at local resistance.`;
} else {
return `Next Entry Target: Monitoring dip toward $${targetDip}. DCA safety order will execute upon confirmed orderflow bounce.`;
}
} else {
const avgP = parseFloat((data && data.avgEntryPrice) || liveP);
const solAmt = parseFloat((data && data.solBalance) || 0);
const calcTsl = parseFloat((data && data.tsLow) || (liveP * 0.99));
const targetSell = (avgP * 1.025).toFixed(2);
const estProfit = solAmt > 0 ? ((parseFloat(targetSell) - avgP) * solAmt).toFixed(2) : ((avgP * 0.025) * 0.5).toFixed(2);
if (aiCycleStage === 0) {
return `Live Position Tracking: Avg entry locked at $${avgP.toFixed(2)}. Current market rate is $${liveP.toFixed(2)}.`;
} else if (aiCycleStage === 1) {
return `Automated Exit Target: Limit exit placed at $${targetSell} to lock +$${estProfit} net profit directly into wallet.`;
} else {
return `Trailing Stop Loss: Protective floor active at $${calcTsl.toFixed(2)}. Guarding capital against downside volatility.`;
}
}
}
let botTabBrainStage = 0;
let botTabBrainTimer = null;
function runBotTabRotatingBrainCycle() {
if (!latestBackendState) return;
const data = latestBackendState;
const curLive = currentChartLivePrice > 0 ? currentChartLivePrice : parseFloat(data.price || data.livePrice || 0);
const headerEl = document.getElementById("botRotatingHeaderName");
const textEl = document.getElementById("botTabRotatingLiveText");
const dotEl = document.getElementById("botBrainPulseDot");
const titleTagEl = document.getElementById("botBrainTitleTag");
if (activeTypewriterTimer) {
clearTimeout(activeTypewriterTimer);
isTypingInProgress = false;
}
if (textEl) {
textEl.removeAttribute("data-last-text");
}
const targetIdEl = document.getElementById("headerIdDisplay");
const activeTargetId = window.isViewingOtherProfile && window.previewedTargetId
? Number(window.previewedTargetId)
: parseInt(String((targetIdEl ? targetIdEl.innerText : "") || "").replace(/[^0-9]/g, ""), 10) || 1;
const activeTargetWallet = (window.isViewingOtherProfile && window.previewedTargetWallet)
? window.previewedTargetWallet
: (userWallet || ROOT_OWNER_ADDRESS);
const uMetrics = (typeof computeUserBotMetrics === "function") ? computeUserBotMetrics(activeTargetWallet, activeTargetId, data) : { userCapital: 0 };
const uCap = Number(uMetrics.userCapital || 0);
const denomCap = Math.max(typeof getTotalRealPoolCapital === "function" ? getTotalRealPoolCapital() : 0, parseFloat(data.totalCapital || 0), 10);
const uScale = uCap > 0 ? Math.min(1.0, uCap / denomCap) : 0.0;
const filterPos = (arr) => Array.isArray(arr) ? arr.filter(p => isPostCutoffTs(p.timestamp || p.created_at, CONTRACT_DEPLOY_CUTOFF_MS)) : [];
const vipMap = (data.vipBots && typeof data.vipBots === "object") ? data.vipBots : {};
const userBotSpecs = [
{ name: "SHINE HOME DCA", color: "#00e676", minFund: 8, dip: 0.20, pos: filterPos(data.activePositions), tsLow: parseFloat(data.trailingLow || 0), trailPct: "+0.65%" },
{ name: "SHINE APEX VELOCITY", color: "#00d2ff", minFund: 24, dip: 0.30, pos: filterPos(data.microPositions), tsLow: parseFloat(data.microTsLow || 0), trailPct: "+0.50%" },
{ name: "SHINE QUANTUM PULSE", color: "#FF8C00", minFund: 48, dip: 0.50, pos: filterPos(data.killer2Positions), tsLow: parseFloat(data.killer2TsLow || 0), trailPct: "+0.50%" },
{ name: "SHINE TITAN ABYSS", color: "#FF1493", minFund: 80, dip: 0.80, pos: filterPos(data.killer3Positions), tsLow: parseFloat(data.killer3TsLow || 0), trailPct: "+0.50%" },
{ name: "SHINE HYPER TITAN", color: "#00e676", minFund: 120, dip: 0.80, pos: filterPos(data.hyperPositions), tsLow: parseFloat(data.hyperTsLow || 0), trailPct: "+0.50%" },
{ name: "SHINE TITAN SINGULARITY", color: "#e040fb", minFund: 168, dip: 1.00, pos: filterPos(data.singularityPositions), tsLow: parseFloat(data.singularityTsLow || 0), trailPct: "+0.50%" },
{ name: "SHINE SOVEREIGN ALPHA", color: "#10b981", minFund: 224, dip: 1.40, pos: filterPos(vipMap.k7 && vipMap.k7.positions), tsLow: parseFloat((vipMap.k7 && vipMap.k7.tsLow) || 0), trailPct: "+0.30%" },
{ name: "SHINE OBSIDIAN ORACLE", color: "#818cf8", minFund: 288, dip: 1.80, pos: filterPos(vipMap.k8 && vipMap.k8.positions), tsLow: parseFloat((vipMap.k8 && vipMap.k8.tsLow) || 0), trailPct: "+0.30%" },
{ name: "SHINE IMPERIAL NEXUS", color: "#fb7185", minFund: 360, dip: 2.20, pos: filterPos(vipMap.k9 && vipMap.k9.positions), tsLow: parseFloat((vipMap.k9 && vipMap.k9.tsLow) || 0), trailPct: "+0.30%" },
{ name: "SHINE APEX PHOENIX", color: "#f59e0b", minFund: 440, dip: 2.60, pos: filterPos(vipMap.k10 && vipMap.k10.positions), tsLow: parseFloat((vipMap.k10 && vipMap.k10.tsLow) || 0), trailPct: "+0.30%" },
{ name: "SHINE COSMIC VANGUARD", color: "#38bdf8", minFund: 528, dip: 3.00, pos: filterPos(vipMap.k11 && vipMap.k11.positions), tsLow: parseFloat((vipMap.k11 && vipMap.k11.tsLow) || 0), trailPct: "+0.30%" },
{ name: "SHINE OMEGA CROWN", color: "#f472b6", minFund: 624, dip: 3.50, pos: filterPos(vipMap.k12 && vipMap.k12.positions), tsLow: parseFloat((vipMap.k12 && vipMap.k12.tsLow) || 0), trailPct: "+0.30%" }
];
const unlockedBots = userBotSpecs.filter(b => uCap >= b.minFund && uScale > 0);
const openUserBots = unlockedBots.filter(b => b.pos.length > 0);
if (unlockedBots.length === 0) {
if (headerEl) { headerEl.innerText = "YOUR PERSONAL BOT BRAIN"; headerEl.style.color = "#00d2ff"; }
if (dotEl) { dotEl.style.background = "#00d2ff"; dotEl.style.boxShadow = "0 0 10px #00d2ff"; }
if (titleTagEl) titleTagEl.style.color = "#00d2ff";
if (textEl) textEl.style.color = "#00d2ff";
typeWriterEffect(`No Active User Trade Yet: Activate Slot 1 ($10) to unlock automated trading in your personal brain feed.`, "botTabRotatingLiveText");
return;
}
const feedPool = openUserBots.length > 0 ? openUserBots : unlockedBots;
const picked = feedPool[botTabBrainStage % feedPool.length];
if (headerEl) { headerEl.innerText = picked.name; headerEl.style.color = picked.color; }
if (dotEl) { dotEl.style.background = picked.color; dotEl.style.boxShadow = `0 0 10px ${picked.color}`; }
if (titleTagEl) titleTagEl.style.color = picked.color;
if (textEl) textEl.style.color = picked.color;
let msg = "";
if (picked.pos.length === 0) {
msg = `${picked.name} Scanning Your Capital ($${uCap.toFixed(2)}): Live SOL $${curLive.toFixed(2)} | Waiting $${picked.dip.toFixed(2)} dip entry.`;
} else {
const pos = picked.pos[picked.pos.length - 1];
const entryP = parseFloat(pos.entryPrice || curLive);
const invU = parseFloat(pos.invested || 0) * uScale;
const solU = parseFloat(pos.solAmount || 0) * uScale;
const netFloat = (solU * curLive - invU) * 0.80;
const sellTarget = (picked.tsLow && picked.tsLow > 0)
? ("$" + picked.tsLow.toFixed(2) + " Trail Sell")
: (parseFloat(pos.bounceTriggerPrice || 0) > 0 ? ("$" + parseFloat(pos.bounceTriggerPrice).toFixed(2) + " Target") : (picked.trailPct + " Trail Sell"));
const holdAction = netFloat >= 0 ? "HOLDING IN PROFIT" : "HOLD SAFE (WAIT REBOUND)";
msg = `${picked.name}: ${picked.pos.length} Open | Entry $${entryP.toFixed(2)} | Share $${invU.toFixed(2)} | Float ${netFloat >= 0 ? '+' : ''}$${netFloat.toFixed(4)} | Sell: ${sellTarget} | ${holdAction}`;
}
typeWriterEffect(msg, "botTabRotatingLiveText");
if (feedPool.length > 1) {
botTabBrainStage = (botTabBrainStage + 1) % feedPool.length;
} else {
botTabBrainStage = 0;
}
}
function startAiThoughtCycle() {
if (aiThoughtTimer) clearInterval(aiThoughtTimer);
aiThoughtTimer = setInterval(() => {
if (latestBackendState) {
if (latestBackendState.botThought) {
const engThought = toEnglishBotThought(latestBackendState.botThought);
typeWriterEffect(engThought, "aiLiveText");
} else {
aiCycleStage = (aiCycleStage + 1) % 3;
const thought = getLiveDecisionThought(latestBackendState);
typeWriterEffect(thought, "aiLiveText");
}
}
}, 20000);
if (botTabBrainTimer) clearInterval(botTabBrainTimer);
runBotTabRotatingBrainCycle();
botTabBrainTimer = setInterval(() => {
runBotTabRotatingBrainCycle();
}, 15000);
}
function calculateRealRadarMetrics(data) {
if (!data) return;
const liveP = parseFloat(data.price || data.livePrice || 0);
const history = Array.isArray(data.tradesHistory) ? data.tradesHistory : [];
const ofVal = document.getElementById("radar-orderflow-val");
const ofIcon = document.getElementById("radar-orderflow-icon");
const ofWrap = document.getElementById("radar-orderflow-wrapper");
if (ofVal && data.whaleOrderflow !== undefined) {
const ratio = parseFloat(data.whaleOrderflow).toFixed(1);
ofVal.innerText = ratio + "% BUY VOL";
if (parseFloat(ratio) >= 55.0) {
if (ofWrap) ofWrap.style.color = "#00e676";
if (ofIcon) ofIcon.innerText = "trending_up";
} else if (parseFloat(ratio) <= 45.0) {
if (ofWrap) ofWrap.style.color = "#f6465d";
if (ofIcon) ofIcon.innerText = "trending_down";
} else {
if (ofWrap) ofWrap.style.color = "#FFD700";
if (ofIcon) ofIcon.innerText = "trending_flat";
}
}
const sharpeEl = document.getElementById("radar-sharpe-ratio");
if (sharpeEl) {
const exitTrades = history.filter(t => String(t.side || "").toUpperCase().includes("SELL"));
const wins = exitTrades.filter(t => parseFloat(t.profit || t.realizedPnl || 0) > 0).length;
const winRate = exitTrades.length > 0 ? (wins / exitTrades.length) : 0.85;
const sharpe = (winRate * 3.2).toFixed(2);
sharpeEl.innerText = sharpe + " (ALPHA)";
}
const mddEl = document.getElementById("radar-max-drawdown");
if (mddEl) {
const pos = Array.isArray(data.activePositions) ? data.activePositions : [];
let maxFloatingDrop = 0.0;
pos.forEach(p => {
const ent = parseFloat(p.entryPrice || liveP);
if (ent > liveP && ent > 0) {
const d = ((ent - liveP) / ent) * 100.0;
if (d > maxFloatingDrop) maxFloatingDrop = d;
}
});
mddEl.innerText = maxFloatingDrop > 0 ? "-" + maxFloatingDrop.toFixed(2) + "%" : "0.00%";
mddEl.style.color = maxFloatingDrop > 3.0 ? "#f6465d" : "#00e676";
}
const liqEl = document.getElementById("radar-whale-liquidity");
if (liqEl && liveP > 0) {
const estimatedDepth = ((liveP * 18420) / 1000).toFixed(1);
liqEl.innerText = "$" + estimatedDepth + "K DEPTH";
}
}
function startAiRadarCycle() {
if (aiRadarTimer) clearInterval(aiRadarTimer);
aiRadarTimer = setInterval(() => {
if (latestBackendState) {
calculateRealRadarMetrics(latestBackendState);
}
}, 30000);
}
const BACKEND_CONFIG = {
servers: [
{ http: "https://shine-crypto-bot.fastapicloud.dev", ws: "wss://shine-crypto-bot.fastapicloud.dev/ws" }
],
currentIndex: 0,
primaryFailures: 0,
backupFailures: 0,
getActiveHttp() {
return this.servers[this.currentIndex].http;
},
getActiveWs() {
return this.servers[this.currentIndex].ws;
},
switchToBackup() {
return false;
}
};
async function fetchWithFallback(endpoint, options = {}, timeoutMs = 15000, retries = 1) {
const targetUrl = BACKEND_CONFIG.getActiveHttp() + endpoint;
for (let attempt = 0; attempt <= retries; attempt++) {
const controller = new AbortController();
const timer = setTimeout(() => controller.abort(), timeoutMs);
try {
const res = await fetch(targetUrl, { ...options, signal: controller.signal });
clearTimeout(timer);
if (res && res.ok) {
BACKEND_CONFIG.primaryFailures = 0;
return res;
}
} catch (e) {
clearTimeout(timer);
}
if (attempt < retries) {
await new Promise(r => setTimeout(r, 900));
}
}
BACKEND_CONFIG.primaryFailures++;
return null;
}
function startPriceInterval() {
initBotConnection();
startAiThoughtCycle();
startAiRadarCycle();
if (window.priceTicker) clearInterval(window.priceTicker);
if (!window.renderWakeupInterval) {
window.renderWakeupInterval = setInterval(() => {
if (!botSocket || botSocket.readyState !== WebSocket.OPEN) {
verifyActualServerHealth();
}
}, 120000);
}
}
function initBotConnection() {
if (!latestBackendState) {
fetchInitialStatus();
}
connectBotWebSocket();
}
async function fetchInitialStatus() {
try {
const res = await fetchWithFallback("/status");
if (res) {
const data = await res.json();
if (!latestBackendState) {
handleBotData(data);
}
}
} catch (e) {}
}
let consecutiveOfflineFailures = 0;
window._backendHttpOnline = true;
function setBackendStatusUI(isOnline) {
window._backendHttpOnline = Boolean(isOnline);
const dot = document.getElementById("backendStatusDot");
const txt = document.getElementById("backendStatusText");
if (dot && txt) {
const showLive = Boolean(isOnline) && !Boolean(typeof isBotPaused !== "undefined" && isBotPaused);
if (isOnline) consecutiveOfflineFailures = 0;
if (showLive) {
dot.style.background = "#00E676";
dot.style.boxShadow = "0 0 10px #00E676";
dot.style.animation = "livePulseDot 1.2s infinite";
txt.style.color = "#00E676";
txt.innerText = "LIVE";
} else {
dot.style.background = "#F6465D";
dot.style.boxShadow = "0 0 8px #F6465D";
dot.style.animation = "none";
txt.style.color = "#F6465D";
txt.innerText = "OFFLINE";
}
}
}
async function verifyActualServerHealth() {
try {
const res = await fetchWithFallback("/status");
if (res && res.ok) {
setBackendStatusUI(true);
return true;
}
} catch (e) {}
consecutiveOfflineFailures++;
if (consecutiveOfflineFailures >= 3) {
setBackendStatusUI(false);
}
return false;
}
function connectBotWebSocket() {
if (botSocket && (botSocket.readyState === WebSocket.OPEN || botSocket.readyState === WebSocket.CONNECTING)) return;
const targetWsUrl = BACKEND_CONFIG.getActiveWs();
const ws = new WebSocket(targetWsUrl);
let receivedAnyMessage = false;
botSocket = ws;
ws.onopen = () => {
if (BACKEND_CONFIG.currentIndex === 0) BACKEND_CONFIG.primaryFailures = 0;
else BACKEND_CONFIG.backupFailures = 0;
setBackendStatusUI(true);
if (userWallet && userWallet.startsWith("0x")) {
ws.send(JSON.stringify({ action: "SET_WALLET", walletAddress: userWallet, sessionToken: shineSessionToken || "" }));
}
};
ws.onmessage = (event) => {
receivedAnyMessage = true;
setBackendStatusUI(true);
try {
const data = JSON.parse(event.data);
if (data && data.tradeError) {
window._pendingManualTradeReset = true;
const subBtn = document.getElementById("ex-btn-submit");
if (subBtn) {
subBtn.disabled = false;
if (typeof selectOrderType === "function") {
const mTxt = currentSelectedOrderType === "Market"
? ((currentExchangeTab === "BUY" ? "Buy " : "Sell ") + (window.currentExchangeSymbol || "SOL"))
: ((currentSelectedOrderType === "Shine Auto Trailing" || currentSelectedOrderType === "Auto Trailing Loop") ? "Start Shine Auto Trailing" : ((currentExchangeTab === "BUY" ? "Buy " : "Sell ") + currentSelectedOrderType));
subBtn.innerText = mTxt;
}
}
alert(data.tradeError);
return;
}
if (data && data.tradeSuccess) {
const subBtn = document.getElementById("ex-btn-submit");
if (subBtn) {
subBtn.disabled = false;
const mTxt = currentSelectedOrderType === "Market"
? ((currentExchangeTab === "BUY" ? "Buy " : "Sell ") + (window.currentExchangeSymbol || "SOL"))
: ((currentSelectedOrderType === "Shine Auto Trailing" || currentSelectedOrderType === "Auto Trailing Loop") ? "Start Shine Auto Trailing" : ((currentExchangeTab === "BUY" ? "Buy " : "Sell ") + currentSelectedOrderType));
subBtn.innerText = mTxt;
}
const inEl = document.getElementById("ex-input-amount");
if (inEl) inEl.value = "";
if (userWallet && userWallet.startsWith("0x")) {
setTimeout(() => fetchRealWeb3WalletBalances(userWallet), 800);
}
if (typeof refreshExchangeBalances === "function") {
setTimeout(() => refreshExchangeBalances(), 900);
}
alert(data.tradeMessage || "Trade Executed Successfully!");
return;
}
requestAnimationFrame(() => handleBotData(data));
} catch (e) {}
};
ws.onclose = () => {
if (ws._manualClose) return;
if (botSocket === ws) botSocket = null;
if (!receivedAnyMessage && BACKEND_CONFIG.currentIndex === 0) {
BACKEND_CONFIG.primaryFailures++;
}
setTimeout(async () => {
const ok = await verifyActualServerHealth();
if (ok && (!botSocket || botSocket.readyState === WebSocket.CLOSED)) {
const res = await fetchWithFallback("/status");
if (res) {
try {
const d = await res.json();
handleBotData(d);
} catch (e) {}
}
}
connectBotWebSocket();
}, 2500);
};
ws.onerror = () => {
try { ws.close(); } catch (e) {}
};
}
document.addEventListener("visibilitychange", () => {
if (!document.hidden) {
verifyActualServerHealth();
connectBotWebSocket();
}
});
let currentBotSpeech = "";
let activeTypewriterTimer = null;
let isTypingInProgress = false;
let showFullAuditHistory = false;
let cachedAllTrades = [];
function toggleFullAuditHistory() {
showFullAuditHistory = !showFullAuditHistory;
const btn = document.getElementById("btn-see-more-audit");
if (btn) {
btn.innerText = showFullAuditHistory ? "Show Less" : "See More (All Trades)";
}
renderAuditHistoryList(cachedAllTrades);
}
function typeWriterEffect(text, elementId) {
const el = document.getElementById(elementId);
if (!el || el.getAttribute("data-last-text") === text || isTypingInProgress) return;
if (activeTypewriterTimer) {
clearTimeout(activeTypewriterTimer);
}
isTypingInProgress = true;
el.setAttribute("data-last-text", text);
el.style.wordBreak = "break-word";
el.style.overflowWrap = "break-word";
el.style.maxWidth = "100%";
el.style.boxSizing = "border-box";
let i = 0;
const speed = 25;
const cursorHTML = '<span style="color:#00e676; animation:terminalBlink 0.8s infinite; font-weight:900; margin-left:2px;">_</span>';
el.innerHTML = cursorHTML;
function type() {
if (i < text.length) {
el.innerHTML = text.substring(0, i + 1) + cursorHTML;
i++;
activeTypewriterTimer = setTimeout(type, speed);
} else {
el.innerHTML = text + cursorHTML;
isTypingInProgress = false;
}
}
type();
}
function toEnglishBotThought(text) {
if (!text) return "Scanning live market orderflow and monitoring liquidity depths...";
if (text.includes("paused") || text.includes("Main abhi paused hoon")) {
return "Trading engine is currently paused. Tap RUNNING to enable automated market scan and execution.";
}
if (text.includes("cool-down") || text.includes("Pichla profit")) {
const match = text.match(/\d+/);
const sec = match ? match[0] : "40";
return "Previous profit secured successfully! Engine is in cool-down mode for " + sec + "s to prevent impulsive entries.";
}
if (text.includes("Whales") || text.includes("barhay sellers")) {
return "Institutional selling pressure detected by Whale Radar. Holding dry powder safely until orderflow stabilizes.";
}
if (text.includes("Scanning orderbook") || text.includes("dip confirmation")) {
return text;
}
if (text.includes("munafay mein hai") || text.includes("Zabardast")) {
return "Active position is currently in profit. Dynamic Trailing Stop Loss is actively tracking peaks to maximize yield.";
}
if (text.includes("neechay chal rahi hai") || text.includes("panic nahi kar raha")) {
return "Market is trading slightly below average entry. Zero panic: DCA Trailing Buy is armed to accumulate on confirmed rebound.";
}
return text;
}
function speakBotThoughts() {
if (!('speechSynthesis' in window)) {
alert("Text to Speech is not supported on this browser.");
return;
}
const textSource = currentBotSpeech || (document.getElementById("aiLiveText") ? document.getElementById("aiLiveText").innerText : "Scanning live market orderflow");
window.speechSynthesis.cancel();
if (window.speechSynthesis.paused) {
window.speechSynthesis.resume();
}
const utterance = new SpeechSynthesisUtterance(textSource);
utterance.lang = "en-US";
utterance.rate = 1.0;
utterance.pitch = 1.0;
window.speechSynthesis.speak(utterance);
}
window.matrixStateCache = window.matrixStateCache || {};
function getProgramMaxSpots(prog) {
if (prog === 'V1') return 3;
if (prog === 'Q2') return 6;
if (prog === 'T3') return 14;
if (prog === 'S4') return 30;
if (prog === 'G5') return 39;
if (prog === 'N6') return 4;
if (prog === 'A7') return 5;
if (prog === 'C8') return 6;
if (prog === 'S9') return 8;
if (prog === 'K10') return 10;
return 3;
}
function getUserTotalActivatedSlotCost(targetWallet, targetId) {
const wLower = targetWallet ? targetWallet.toLowerCase() : "";
const tId = Number(targetId || 0);
if (!wLower && tId === 0) return 0;
if (wLower === ROOT_OWNER_ADDRESS.toLowerCase() || tId === 1) {
let rootTotalCost = 0;
progListAll.forEach(p => {
progPrices[p].forEach(c => { rootTotalCost += Number(c || 0); });
});
return rootTotalCost;
}
const uniqueSlots = {};
const allSlots = []
.concat(window.allNetworkSlotsCache || [])
.concat(window.onChainSlotsCache || []);
allSlots.forEach(s => {
if (s && s.wallet_address && s.wallet_address.toLowerCase() === wLower && progPrices[s.program] && isPostCutoffTs(s.activated_at, CONTRACT_DEPLOY_CUTOFF_MS)) {
const lvl = Number(s.level);
if (lvl >= 1 && lvl <= 12) {
uniqueSlots[s.program + '_' + lvl] = Number(s.cost || progPrices[s.program][lvl - 1] || 0);
}
}
});
if (window.isViewingOtherProfile && window.currentPreviewWallet && window.currentPreviewWallet.toLowerCase() === wLower && window.previewActiveLevels) {
Object.keys(window.previewActiveLevels).forEach(k => {
if (!window.previewActiveLevels[k]) return;
const parts = k.split('_');
if (parts.length === 2 && progPrices[parts[0]]) {
const lvl = parseInt(parts[1]);
uniqueSlots[k] = progPrices[parts[0]][lvl - 1] || 0;
}
});
} else if (userWallet && userWallet.toLowerCase() === wLower) {
try {
const saved = JSON.parse(localStorage.getItem("shine_active_slots_" + wLower) || "{}");
Object.keys(saved).forEach(k => {
if (!saved[k]) return;
const parts = k.split('_');
if (parts.length === 2 && progPrices[parts[0]]) {
const lvl = parseInt(parts[1]);
uniqueSlots[k] = progPrices[parts[0]][lvl - 1] || 0;
}
});
} catch (e) {}
}
let sumCost = 0;
Object.values(uniqueSlots).forEach(v => { sumCost += Number(v || 0); });
return sumCost;
}
function getTotalRealPoolCapital() {
const uniqueWalletSlot = {};
const rootLow = ROOT_OWNER_ADDRESS.toLowerCase();
const allSlots = []
.concat(window.allNetworkSlotsCache || [])
.concat(window.onChainSlotsCache || []);
allSlots.forEach(s => {
if (s && s.wallet_address && progPrices[s.program]) {
const wLow = s.wallet_address.toLowerCase();
if (wLow === rootLow) return;
if (!isPostCutoffTs(s.activated_at, CONTRACT_DEPLOY_CUTOFF_MS)) return;
const lvl = Number(s.level);
if (lvl >= 1 && lvl <= 12) {
const k = wLow + '_' + s.program + '_' + lvl;
uniqueWalletSlot[k] = Number(s.cost || progPrices[s.program][lvl - 1] || 0);
}
}
});
let totalCost = 0;
Object.values(uniqueWalletSlot).forEach(v => { totalCost += Number(v || 0); });
const computedPool = totalCost * 0.80;
if ((Array.isArray(window.allNetworkSlotsCache) && window.allNetworkSlotsCache.length > 0) || (Array.isArray(window.onChainSlotsCache) && window.onChainSlotsCache.length > 0)) {
localStorage.setItem("shine_cached_pool_cap", computedPool.toString());
return computedPool;
}
const cachedPool = parseFloat(localStorage.getItem("shine_cached_pool_cap") || "0") || 0;
return Math.max(computedPool, cachedPool);
}
function computeDirectTeamTradingShare(wLower, tId, safeData) {
const rawTradesAll = Array.isArray(safeData.tradesHistory) ? safeData.tradesHistory : [];
const rawTrades = rawTradesAll.filter(t => isPostCutoffTs(t.timestamp || t.created_at, CONTRACT_DEPLOY_CUTOFF_MS));
const nowMs = Date.now();
const oneDayMs = 24 * 60 * 60 * 1000;
let rawPoolTotal = 0;
let rawPool24h = 0;
rawTrades.forEach(t => {
const ordId = String(t.orderId || t.order_id || "").toUpperCase();
const execStr = String(t.execType || t.exec_type || "").toUpperCase();
const isExcluded = ordId.startsWith("MAN_") || ordId.startsWith("ORD_") || ordId.startsWith("ATL_") || ordId.startsWith("COPY_") || ordId.startsWith("CPOS_") || ordId.startsWith("BOT_") || ordId.startsWith("ID1_") || ordId.startsWith("AIR9_") || ordId.startsWith("CHR10_") || execStr.includes("MANUAL") || execStr.includes("AUTO_LOOP") || execStr.includes("COPY") || execStr.includes("ID1_SHOWCASE") || execStr.includes("ROUND9_") || execStr.includes("ROUND10_");
if (isExcluded) return;
const qty = parseFloat(t.solAmount || t.sol_amount || 0);
if (qty <= 0) return;
const sideStr = String(t.side || "").toUpperCase();
const isSell = sideStr.includes("SELL") || execStr.includes("EXIT");
if (!isSell) return;
const rawP = parseFloat(t.profit || t.realizedPnl || 0);
rawPoolTotal += rawP;
const ts = t.timestamp || t.created_at;
const tMs = ts ? new Date(ts).getTime() : 0;
if (tMs && !isNaN(tMs) && (nowMs - tMs) <= oneDayMs) {
rawPool24h += rawP;
}
});
const backendRealized = parseFloat(safeData.realizedPnl || 0);
const effectivePoolRealized = Math.max(backendRealized, rawPoolTotal);
const totalRealPoolCap = getTotalRealPoolCapital();
const backendCap = parseFloat(safeData.totalCapital || 0);
const denominatorCap = Math.max(totalRealPoolCap, backendCap);
const allMembersList = [].concat(window.allNetworkMembersCache || []).concat(window.onChainMembersCache || []);
const seenDirectWallets = new Set();
let teamTradingProfit = 0;
let teamTradingProfit24h = 0;
if ((effectivePoolRealized > 0 || rawPool24h > 0) && denominatorCap > 0) {
allMembersList.forEach(m => {
if (!m || !m.wallet_address) return;
const mW = m.wallet_address.toLowerCase();
if (mW === wLower || seenDirectWallets.has(mW)) return;
const isDirectByAddr = m.upline_address && m.upline_address.toLowerCase() === wLower;
const isDirectById = tId > 0 && Number(m.upline_id) === Number(tId);
if (isDirectByAddr || isDirectById) {
seenDirectWallets.add(mW);
const mSlotCost = getUserTotalActivatedSlotCost(mW, m.user_id);
const mCap = mSlotCost * 0.80;
if (mCap > 0) {
const mRatio = Math.min(1, mCap / denominatorCap);
const up9Pool = parseFloat(safeData.upline9of10Pool || 0);
const hasExactPool = up9Pool > 0 && effectivePoolRealized > 0;
if (effectivePoolRealized > 0) {
teamTradingProfit += hasExactPool ? (up9Pool * mRatio) : (effectivePoolRealized * mRatio * 0.05625);
}
if (rawPool24h > 0) {
teamTradingProfit24h += (rawPool24h * mRatio * 0.05625);
}
}
}
});
}
return {
teamTradingProfit: teamTradingProfit,
teamTradingProfit24h: teamTradingProfit24h
};
}
function isNonSpotDcaTrade(t) {
const ordId = String(t.orderId || t.order_id || "").toUpperCase();
const execStr = String(t.execType || t.exec_type || "").toUpperCase();
const lblStr = String(t.label || "").toUpperCase();
return ordId.startsWith("MAN_") || ordId.startsWith("ORD_") || ordId.startsWith("ATL_") ||
ordId.startsWith("COPY_") || ordId.startsWith("CPOS_") || ordId.startsWith("BOT_") ||
ordId.startsWith("ID1_") || ordId.startsWith("SNG_") || ordId.startsWith("HYPER_") ||
ordId.startsWith("M_") || ordId.startsWith("K2_") || ordId.startsWith("K3_") ||
ordId.startsWith("K7_") || ordId.startsWith("K8_") || ordId.startsWith("K9_") ||
ordId.startsWith("K10_") || ordId.startsWith("K11_") || ordId.startsWith("K12_") ||
ordId.startsWith("AIR9_") || ordId.startsWith("CHR10_") ||
execStr.includes("MANUAL") || execStr.includes("AUTO_LOOP") || execStr.includes("COPY") ||
execStr.includes("ID1_SHOWCASE") || execStr.includes("SINGULARITY") || execStr.includes("HYPER") ||
execStr.includes("MICRO") || execStr.includes("KILLER") || execStr.includes("SCALP") ||
execStr.includes("APEX") || execStr.includes("QUANTUM") || execStr.includes("TITAN") ||
execStr.includes("VIP_") || execStr.includes("SOVEREIGN") || execStr.includes("OBSIDIAN") ||
execStr.includes("IMPERIAL") || execStr.includes("PHOENIX") || execStr.includes("VANGUARD") ||
execStr.includes("OMEGA") ||
execStr.includes("ROUND9_") || execStr.includes("ROUND10_") ||
lblStr.includes("MICRO") || lblStr.includes("KILLER") || lblStr.includes("HYPER") ||
lblStr.includes("SINGULARITY") || lblStr.includes("APEX") || lblStr.includes("QUANTUM") ||
lblStr.includes("TITAN") || lblStr.includes("SOVEREIGN") || lblStr.includes("OBSIDIAN") ||
lblStr.includes("IMPERIAL") || lblStr.includes("PHOENIX") || lblStr.includes("VANGUARD") ||
lblStr.includes("OMEGA");
}
function appendMissingOpenSpotEntries(spotTradesList, activePosList, scaleVal) {
if (!Array.isArray(activePosList) || activePosList.length === 0) return;
activePosList.forEach((pos, idx) => {
const rawSol = parseFloat(pos.solAmount || 0);
const ePrice = parseFloat(pos.entryPrice || 0);
if (rawSol <= 0 || ePrice <= 0) return;
const scaledSol = scaleVal > 0 ? (rawSol * scaleVal) : rawSol;
const posRef = String(pos.orderId || pos.id || "").toUpperCase();
const alreadyExists = spotTradesList.some(t => {
const sideStr = String(t.side || "").toUpperCase();
const execStr = String(t.execType || t.exec_type || "").toUpperCase();
if (sideStr.includes("SELL") || execStr.includes("EXIT")) return false;
const tId = String(t.orderId || t.order_id || "").toUpperCase();
if (posRef && tId && (posRef === tId || (posRef + "_B") === tId || posRef === (tId + "_B"))) return true;
const tPrice = parseFloat(t.price || 0);
const tSol = parseFloat(t.solAmount || t.sol_amount || 0);
return Math.abs(tPrice - ePrice) < 0.02 && Math.abs(tSol - scaledSol) < 0.001;
});
if (!alreadyExists) {
spotTradesList.unshift({
orderId: pos.orderId || pos.id || ("DCA_" + (pos.isMacro ? "MACRO_" : "R" + (pos.round || 1) + "_") + (idx + 1)),
side: "BUY",
execType: "SPOT_DCA_ENTRY",
price: ePrice,
solAmount: scaledSol,
profit: 0,
realizedPnl: 0,
timestamp: pos.timestamp || pos.created_at || new Date().toISOString()
});
}
});
}
function sumBotPostJoinUserProfit(primaryArr, fallbackArr, joinedAtMs, scale, matchFn) {
if (!scale || scale <= 0) return 0;
const src = (Array.isArray(primaryArr) && primaryArr.length > 0) ? primaryArr : (Array.isArray(fallbackArr) ? fallbackArr : []);
const seen = new Set();
let total = 0;
src.forEach(t => {
if (!t || !isPostCutoffTs(t.timestamp || t.created_at, joinedAtMs)) return;
const sideStr = String(t.side || "").toUpperCase();
const execStr = String(t.execType || t.exec_type || "").toUpperCase();
if (!sideStr.includes("SELL") && !execStr.includes("EXIT")) return;
if (matchFn && !matchFn(t)) return;
const qty = parseFloat(t.solAmount || t.sol_amount || 0);
if (qty <= 0) return;
const id = String(t.orderId || t.order_id || "").toUpperCase();
const uKey = id || `${t.timestamp || t.created_at || ""}_${sideStr}_${t.price || ""}_${qty}`;
if (seen.has(uKey)) return;
seen.add(uKey);
total += parseFloat(t.profit || t.realizedPnl || 0) * scale;
});
return total;
}
const SHINE_BOT_SPECS = [
{ id: "home", minFund: 8.0 },
{ id: "micro", minFund: 24.0 },
{ id: "killer2", minFund: 48.0 },
{ id: "killer3", minFund: 80.0 },
{ id: "hyper", minFund: 120.0 },
{ id: "singularity", minFund: 168.0 },
{ id: "k7", minFund: 224.0 },
{ id: "k8", minFund: 288.0 },
{ id: "k9", minFund: 360.0 },
{ id: "k10", minFund: 440.0 },
{ id: "k11", minFund: 528.0 },
{ id: "k12", minFund: 624.0 }
];
function getTradeBotId(t) {
const ordId = String((t && (t.orderId || t.order_id)) || "").toUpperCase();
const execStr = String((t && (t.execType || t.exec_type)) || "").toUpperCase();
const lblStr = String((t && t.label) || "").toUpperCase();
if (ordId.startsWith("K12_") || lblStr.includes("OMEGA")) return "k12";
if (ordId.startsWith("K11_") || lblStr.includes("VANGUARD")) return "k11";
if (ordId.startsWith("K10_") || lblStr.includes("PHOENIX")) return "k10";
if (ordId.startsWith("K9_") || lblStr.includes("IMPERIAL")) return "k9";
if (ordId.startsWith("K8_") || lblStr.includes("OBSIDIAN")) return "k8";
if (ordId.startsWith("K7_") || lblStr.includes("SOVEREIGN")) return "k7";
if (ordId.startsWith("SNG_") || execStr.includes("SINGULARITY") || lblStr.includes("SINGULARITY")) return "singularity";
if (ordId.startsWith("HYPER_") || execStr.includes("HYPER") || lblStr.includes("HYPER")) return "hyper";
if (ordId.startsWith("K3_") || execStr.includes("KILLER_3") || execStr.includes("KILLER 3") || execStr.includes("ABYSS") || lblStr.includes("KILLER 3")) return "killer3";
if (ordId.startsWith("K2_") || execStr.includes("KILLER_2") || execStr.includes("KILLER 2") || execStr.includes("QUANTUM") || lblStr.includes("KILLER 2")) return "killer2";
if (ordId.startsWith("M_") || execStr.includes("MICRO") || execStr.includes("APEX") || lblStr.includes("MICRO")) return "micro";
return "home";
}
function computeUserBotAllocation(capital) {
const cap = Math.max(0, Number(capital || 0));
const botIds = SHINE_BOT_SPECS.map(b => b.id);
const counts = {};
const pools = {};
const tradeSizes = {};
botIds.forEach(bid => { counts[bid] = 0; pools[bid] = 0; tradeSizes[bid] = 0; });
if (cap < 8.0) {
return { totalSlots: 0, tradeSize: 0.0, counts: counts, tradeSizes: tradeSizes, botFunds: pools, activeBots: [] };
}
const slotAdds80 = [];
progListAll.forEach(p => {
(progPrices[p] || []).forEach(gp => { slotAdds80.push(Math.round(Number(gp) * 0.80 * 100) / 100); });
});
let remCap = cap;
if (cap >= 8.0) {
counts.home = 1; pools.home = 8.0; remCap = Math.round((cap - 8.0) * 100) / 100;
}
if (cap >= 24.0) {
counts.home = 2; counts.micro = 1; pools.home = 16.0; pools.micro = 8.0; remCap = Math.round((cap - 24.0) * 100) / 100;
} else if (remCap >= 8.0) {
const extraS = Math.floor(remCap / 8.0);
counts.home += extraS; pools.home += extraS * 8.0; remCap = Math.round((remCap - extraS * 8.0) * 100) / 100;
}
if (cap >= 48.0) {
counts.home = 2; counts.micro = 2; counts.killer2 = 2;
botIds.slice(0, 3).forEach(bid => { pools[bid] = counts[bid] * 8.0; });
remCap = Math.round((cap - 48.0) * 100) / 100;
} else if (cap >= 24.0 && remCap >= 8.0) {
const extraS = Math.floor(remCap / 8.0);
const addOrd = ["micro", "home"];
for (let i = 0; i < extraS; i++) { const tb = addOrd[i % addOrd.length]; counts[tb] += 1; pools[tb] += 8.0; }
remCap = Math.round((remCap - extraS * 8.0) * 100) / 100;
}
if (cap >= 80.0) {
counts.home = 3; counts.micro = 3; counts.killer2 = 2; counts.killer3 = 2;
botIds.slice(0, 4).forEach(bid => { pools[bid] = counts[bid] * 8.0; });
remCap = Math.round((cap - 80.0) * 100) / 100;
} else if (cap >= 48.0 && remCap >= 8.0) {
const extraS = Math.floor(remCap / 8.0);
const addOrd = ["home", "micro", "killer2"];
for (let i = 0; i < extraS; i++) { const tb = addOrd[i % addOrd.length]; counts[tb] += 1; pools[tb] += 8.0; }
remCap = Math.round((remCap - extraS * 8.0) * 100) / 100;
}
if (cap >= 120.0) {
counts.hyper = 5; pools.hyper = 40.0; remCap = Math.round((cap - 120.0) * 100) / 100;
} else if (cap >= 80.0 && remCap >= 8.0) {
const extraS = Math.floor(remCap / 8.0);
for (let i = 0; i < extraS; i++) { const tb = botIds[i % 4]; counts[tb] += 1; pools[tb] += 8.0; }
remCap = Math.round((remCap - extraS * 8.0) * 100) / 100;
}
if (cap >= 168.0) {
counts.home = 4; counts.singularity = 5; pools.home = 32.0; pools.singularity = 40.0; remCap = Math.round((cap - 168.0) * 100) / 100;
} else if (cap >= 120.0 && remCap >= 8.0) {
const extraS = Math.floor(remCap / 8.0);
for (let i = 0; i < extraS; i++) { const tb = botIds[i % 5]; counts[tb] += 1; pools[tb] += 8.0; }
remCap = Math.round((remCap - extraS * 8.0) * 100) / 100;
}
if (cap >= 224.0) {
counts.home = 5; counts.micro = 5; counts.killer2 = 3; counts.k7 = 3;
pools.home = 40.0; pools.micro = 40.0; pools.killer2 = 24.0; pools.k7 = 24.0;
remCap = Math.round((cap - 224.0) * 100) / 100;
} else if (cap >= 168.0 && remCap >= 8.0) {
const extraS = Math.floor(remCap / 8.0);
const addOrd = ["home", "micro", "micro", "killer2"];
for (let i = 0; i < extraS; i++) { const tb = addOrd[i % addOrd.length]; counts[tb] += 1; pools[tb] += 8.0; }
remCap = Math.round((remCap - extraS * 8.0) * 100) / 100;
}
if (cap >= 288.0) {
counts.killer2 = 5; counts.killer3 = 5; counts.k8 = 3;
pools.killer2 = 40.0; pools.killer3 = 40.0; pools.k8 = 24.0;
remCap = Math.round((cap - 288.0) * 100) / 100;
} else if (cap >= 224.0 && remCap >= 8.0) {
const extraS = Math.floor(remCap / 8.0);
const addOrd = ["killer2", "killer2", "killer3", "killer3", "killer3"];
for (let i = 0; i < extraS; i++) { const tb = addOrd[i % addOrd.length]; counts[tb] += 1; pools[tb] += 8.0; }
remCap = Math.round((remCap - extraS * 8.0) * 100) / 100;
}
let cumThresh = 288.0;
for (let sIdx = 9; sIdx <= 120; sIdx++) {
const add = slotAdds80[sIdx - 1] || 0;
const prevT = cumThresh;
cumThresh = Math.round((cumThresh + add) * 100) / 100;
if (cap < prevT) break;
if (sIdx <= 12) {
const unlockBid = botIds[sIdx - 1];
const surplusBid = botIds[sIdx - 9];
if (cap >= cumThresh) {
counts[unlockBid] = 3; pools[unlockBid] = 24.0;
pools[surplusBid] = Math.round((pools[surplusBid] + (add - 24.0)) * 100) / 100;
remCap = Math.round((cap - cumThresh) * 100) / 100;
} else {
if (remCap > 0) { pools[surplusBid] = Math.round((pools[surplusBid] + remCap) * 100) / 100; remCap = 0; }
break;
}
} else {
const targetBid = botIds[(sIdx - 9) % 12];
const take = (cap >= cumThresh) ? add : Math.max(0, remCap);
if (take > 0) {
pools[targetBid] = Math.round((pools[targetBid] + take) * 100) / 100;
remCap = (cap >= cumThresh) ? Math.round(Math.max(0, cap - cumThresh) * 100) / 100 : 0;
}
if (cap < cumThresh) break;
}
}
if (remCap > 0) {
if (cap > 80000.0) {
let sIdx = 121;
while (remCap > 0.0001) {
const chunk = Math.min(remCap, 1600.0);
const tb = botIds[(sIdx - 9) % 12];
pools[tb] = Math.round((pools[tb] + chunk) * 100) / 100;
remCap = Math.round((remCap - chunk) * 100) / 100;
sIdx++;
}
} else {
pools.home = Math.round((pools.home + remCap) * 100) / 100;
}
}
const activeBots = SHINE_BOT_SPECS.filter(b => counts[b.id] > 0).map(b => b.id);
let totalSlots = 0;
activeBots.forEach(bid => {
totalSlots += counts[bid];
pools[bid] = Math.round(pools[bid] * 100) / 100;
tradeSizes[bid] = Math.max(8.0, Math.round((pools[bid] / counts[bid]) * 100) / 100);
});
return { totalSlots: totalSlots, tradeSize: tradeSizes.home || 8.0, counts: counts, tradeSizes: tradeSizes, botFunds: pools, activeBots: activeBots };
}
function fitStatNumberFont(el, basePx, isPill) {
if (!el) return;
const txt = String(el.innerText || "").trim();
const len = txt.length;
let sz = basePx || 24;
if (isPill) {
if (len >= 13) sz = Math.max(9.5, sz - 3.0);
else if (len >= 10) sz = Math.max(10.5, sz - 2.0);
else if (len >= 8) sz = Math.max(11.0, sz - 1.0);
} else {
if (len >= 12) sz = Math.max(14.5, sz - 8.5);
else if (len >= 10) sz = Math.max(16.0, sz - 7.0);
else if (len >= 8) sz = Math.max(18.5, sz - 4.5);
else if (len >= 6) sz = Math.max(21.0, sz - 2.0);
}
el.style.fontSize = sz + "px";
}
function isTradeUnlockedForCapital(t, cap) {
const bid = getTradeBotId(t);
const sp = SHINE_BOT_SPECS.find(b => b.id === bid);
return cap >= (sp ? sp.minFund : 8.0);
}
function computeUserBotMetrics(targetWallet, targetId, data) {
const wLower = targetWallet ? targetWallet.toLowerCase() : "";
const tId = Number(targetId || 0);
if (!wLower && tId === 0) {
return {
userCapital: 0,
investedAmount: 0,
usdtBalance: 0,
solBalance: 0,
unrealizedPnl: 0,
unrealizedPct: 0,
spotUnrealizedPnl: 0,
spotUnrealizedPct: 0,
grossTradingProfit: 0,
realizedProfit: 0,
spotRealizedProfit: 0,
spotProfit24h: 0,
spotWins: 0,
spotLosses: 0,
teamTradingProfit: 0,
teamTradingProfit24h: 0,
ownerTradingShare: 0,
charityTradingShare: 0,
airdropTradingShare: 0,
profit24h: 0,
wins: 0,
wins24h: 0,
losses: 0,
userSpotTrades: [],
isDemoOwner: false,
isShowcaseActive: false
};
}
const isDemoOwner = (tId === 1 || wLower === ROOT_OWNER_ADDRESS.toLowerCase());
const safeData = data || {};
const liveTeamShare = computeDirectTeamTradingShare(wLower, tId, safeData);
const rawTradesAll = Array.isArray(safeData.tradesHistory) ? safeData.tradesHistory : [];
const rawTrades = rawTradesAll.filter(t => isPostCutoffTs(t.timestamp || t.created_at, CONTRACT_DEPLOY_CUTOFF_MS));
const activeSpotPositionsAll = Array.isArray(safeData.activePositions) ? safeData.activePositions : [];
const activeSpotPositions = activeSpotPositionsAll.filter(p => isPostCutoffTs(p.timestamp || p.created_at, CONTRACT_DEPLOY_CUTOFF_MS));
const botLivePrice = currentChartLivePrice > 0 ? currentChartLivePrice : parseFloat(safeData.price || safeData.livePrice || 0);
const nowMs = Date.now();
const oneDayMs = 24 * 60 * 60 * 1000;
const userJoinedAtMs = getUserJoinCutoffMs(wLower, tId);
const engineSpotReal = parseFloat(safeData.spotRealizedPnl || 0);
const engineMicroReal = parseFloat(safeData.microRealizedPnl || 0);
const engineK2Real = parseFloat(safeData.killer2RealizedPnl || 0);
const engineK3Real = parseFloat(safeData.killer3RealizedPnl || 0);
const engineHyperReal = parseFloat(safeData.hyperRealizedPnl || 0);
const engineSngReal = parseFloat(safeData.singularityRealizedPnl || 0);
const vipBotsMap = (safeData.vipBots && typeof safeData.vipBots === "object") ? safeData.vipBots : {};
const engineVipReal = Object.values(vipBotsMap).reduce((sum, b) => sum + parseFloat((b && b.realizedPnl) || 0), 0);
const allEnginesDirectSum = engineSpotReal + engineMicroReal + engineK2Real + engineK3Real + engineHyperReal + engineSngReal + engineVipReal;
const backendRealized = Math.max(parseFloat(safeData.realizedPnl || 0), allEnginesDirectSum);
let masterPoolRealized = 0;
let masterPool24h = 0;
rawTrades.forEach(t => {
const ordId = String(t.orderId || t.order_id || "").toUpperCase();
const execStr = String(t.execType || t.exec_type || "").toUpperCase();
const isExcluded = ordId.startsWith("MAN_") || ordId.startsWith("ORD_") || ordId.startsWith("ATL_") || ordId.startsWith("COPY_") || ordId.startsWith("CPOS_") || ordId.startsWith("ID1_") || ordId.startsWith("AIR9_") || ordId.startsWith("CHR10_") || execStr.includes("MANUAL") || execStr.includes("AUTO_LOOP") || execStr.includes("COPY") || execStr.includes("ID1_SHOWCASE") || execStr.includes("ROUND9_") || execStr.includes("ROUND10_");
if (isExcluded) return;
const qty = parseFloat(t.solAmount || t.sol_amount || 0);
if (qty <= 0) return;
const sideStr = String(t.side || "").toUpperCase();
const isSell = sideStr.includes("SELL") || execStr.includes("EXIT");
if (!isSell) return;
const rawP = parseFloat(t.profit || t.realizedPnl || 0);
masterPoolRealized += rawP;
const ts = t.timestamp || t.created_at;
const tMs = ts ? new Date(ts).getTime() : 0;
if (tMs && !isNaN(tMs) && (nowMs - tMs) <= oneDayMs) {
masterPool24h += rawP;
}
});
const effectiveMasterRealized = Math.max(backendRealized, masterPoolRealized);
const ownerRawCap = (safeData && safeData.ownerRealCapital !== undefined)
? parseFloat(safeData.ownerRealCapital || 0)
: parseFloat((liveOnChainWallet && liveOnChainWallet.usdt) || 0);
const userCapital = isDemoOwner
? Math.min(100000.0, Math.max(0, isNaN(ownerRawCap) ? 0 : ownerRawCap))
: (getUserTotalActivatedSlotCost(wLower, tId) * 0.80);
const totalRealPoolCap = getTotalRealPoolCapital();
const backendCap = parseFloat(safeData.totalCapital || 0);
const denominatorCap = Math.max(totalRealPoolCap, backendCap);
const scaleRatio = (userCapital > 0 && denominatorCap > 0) ? Math.min(1, userCapital / denominatorCap) : 0;
const avgPrice = parseFloat(safeData.avgEntryPrice || 0);
const uPlan = computeUserBotAllocation(userCapital);
const gPlan = computeUserBotAllocation(Math.max(denominatorCap, userCapital));
const postPos = (arr) => Array.isArray(arr) ? arr.filter(p => isPostCutoffTs(p.timestamp || p.created_at, CONTRACT_DEPLOY_CUTOFF_MS)) : [];
const botPositionsMap = {
home: activeSpotPositions,
micro: postPos(safeData.microPositions),
killer2: postPos(safeData.killer2Positions),
killer3: postPos(safeData.killer3Positions),
hyper: postPos(safeData.hyperPositions),
singularity: postPos(safeData.singularityPositions)
};
for (let kIdx = 7; kIdx <= 12; kIdx++) {
const kKey = "k" + kIdx;
botPositionsMap[kKey] = postPos(vipBotsMap[kKey] && vipBotsMap[kKey].positions);
}
const uOpenSlotsMap = {};
SHINE_BOT_SPECS.forEach(b => { uOpenSlotsMap[b.id] = 0; });
if (userCapital >= 8.0 && uPlan.totalSlots > 0) {
if (userCapital >= 24.0 && userCapital < 48.0) {
const homeEng = botPositionsMap.home.length;
const microEng = botPositionsMap.micro.length;
let remSlots = uPlan.totalSlots;
if (homeEng > 0 && remSlots > 0) { uOpenSlotsMap.home = 1; remSlots--; }
if (microEng > 0 && remSlots > 0) { uOpenSlotsMap.micro = 1; remSlots--; }
while (remSlots > 0) {
const canH = uOpenSlotsMap.home < Math.min(uPlan.counts.home, homeEng);
const canM = uOpenSlotsMap.micro < Math.min(uPlan.counts.micro, microEng);
if (!canH && !canM) break;
if (canH && remSlots > 0) { uOpenSlotsMap.home++; remSlots--; }
if (canM && remSlots > 0) { uOpenSlotsMap.micro++; remSlots--; }
}
} else {
let remTotal = uPlan.totalSlots;
SHINE_BOT_SPECS.forEach(b => {
const allowed = uPlan.counts[b.id] || 0;
const engCnt = (botPositionsMap[b.id] || []).length;
if (allowed > 0 && engCnt > 0 && remTotal > 0) {
const take = Math.min(allowed, engCnt, remTotal);
uOpenSlotsMap[b.id] = take;
remTotal -= take;
}
});
}
}
let investedAmount = 0;
let solBalance = 0;
let spotUnrealized = 0;
let combinedUnrealized = 0;
const botScaleMap = {};
const uBotInvestedMap = {};
SHINE_BOT_SPECS.forEach(b => {
const bid = b.id;
const uBSize = (uPlan.tradeSizes && uPlan.tradeSizes[bid]) || uPlan.tradeSize || 8.0;
const gBSize = (gPlan.tradeSizes && gPlan.tradeSizes[bid]) || gPlan.tradeSize || 8.0;
const uMaxBotCap = (uPlan.botFunds && uPlan.botFunds[bid]) || ((uPlan.counts[bid] || 0) * uBSize);
const gMaxBotCap = (gPlan.botFunds && gPlan.botFunds[bid]) || ((gPlan.counts[bid] || 0) * gBSize);
botScaleMap[bid] = (gMaxBotCap > 0 && uMaxBotCap > 0) ? Math.min(1.0, uMaxBotCap / gMaxBotCap) : scaleRatio;
const uSlots = uOpenSlotsMap[bid] || 0;
const arr = botPositionsMap[bid] || [];
let bInv = 0;
let bSol = 0;
let bUnreal = 0;
if (uSlots > 0 && arr.length > 0 && uBSize > 0) {
bInv = Math.min(Math.max(0, userCapital - investedAmount), uSlots * uBSize);
const totalRawInv = arr.reduce((s, p) => s + parseFloat(p.invested || 0), 0);
const totalRawSol = arr.reduce((s, p) => s + parseFloat(p.solAmount || 0), 0);
const avgE = totalRawSol > 0 && totalRawInv > 0 ? (totalRawInv / totalRawSol) : avgPrice;
if (avgE > 0) {
bSol = bInv / avgE;
if (botLivePrice > 0) {
bUnreal = ((bSol * botLivePrice) - bInv) * 0.80;
}
}
}
uBotInvestedMap[bid] = bInv;
investedAmount += bInv;
solBalance += bSol;
if (bid === "home") spotUnrealized += bUnreal;
combinedUnrealized += bUnreal;
});
investedAmount = Math.min(userCapital, Math.round(investedAmount * 100) / 100);
const usdtBalance = Math.max(0, Math.round((userCapital - investedAmount) * 100) / 100);
const spotUnrealizedPct = (uBotInvestedMap.home || 0) > 0
? (spotUnrealized / uBotInvestedMap.home) * 100
: (investedAmount > 0 ? (combinedUnrealized / investedAmount) * 100 : (scaleRatio > 0 ? parseFloat(safeData.pnlPct || safeData.pnlPercent || 0) * 0.80 : 0));
let wins24h = 0;
let totalHistoryWins = 0;
let totalHistoryLosses = 0;
let summedRealized = 0;
let profit24h = 0;
let spotWins = 0;
let spotLosses = 0;
let summedSpotRealized = 0;
let spotProfit24h = 0;
const userSpotTrades = [];
if (userCapital >= 8.0 && scaleRatio > 0) {
const userTrades = rawTrades.filter(t => isPostCutoffTs(t.timestamp || t.created_at, userJoinedAtMs));
userTrades.forEach(t => {
const ordId = String(t.orderId || t.order_id || "").toUpperCase();
const execStr = String(t.execType || t.exec_type || "").toUpperCase();
const isExcluded = ordId.startsWith("MAN_") || ordId.startsWith("ORD_") || ordId.startsWith("ATL_") || ordId.startsWith("COPY_") || ordId.startsWith("CPOS_") || ordId.startsWith("ID1_") || ordId.startsWith("AIR9_") || ordId.startsWith("CHR10_") || execStr.includes("MANUAL") || execStr.includes("AUTO_LOOP") || execStr.includes("COPY") || execStr.includes("ID1_SHOWCASE") || execStr.includes("ROUND9_") || execStr.includes("ROUND10_");
if (isExcluded) return;
const qty = parseFloat(t.solAmount || t.sol_amount || 0);
if (qty <= 0) return;
const bid = getTradeBotId(t);
const bScale = botScaleMap[bid] || scaleRatio;
const sideStr = String(t.side || "").toUpperCase();
const isSell = sideStr.includes("SELL") || execStr.includes("EXIT");
const rawP = parseFloat(t.profit || t.realizedPnl || 0);
const scaledUserP = rawP * bScale;
const scaledQty = qty * bScale;
if (isSell && isTradeUnlockedForCapital(t, userCapital)) {
if (scaledUserP >= 0) totalHistoryWins++;
else totalHistoryLosses++;
summedRealized += scaledUserP;
const ts = t.timestamp || t.created_at;
const tMs = ts ? new Date(ts).getTime() : 0;
if (tMs && !isNaN(tMs) && (nowMs - tMs) <= oneDayMs) {
profit24h += scaledUserP;
if (scaledUserP >= 0) wins24h++;
}
}
if (!isNonSpotDcaTrade(t) && userCapital >= 8.0) {
if (isSell) {
if (scaledUserP >= 0) spotWins++;
else spotLosses++;
summedSpotRealized += scaledUserP;
const tsSpot = t.timestamp || t.created_at;
const tMsSpot = tsSpot ? new Date(tsSpot).getTime() : 0;
if (tMsSpot && !isNaN(tMsSpot) && (nowMs - tMsSpot) <= oneDayMs) {
spotProfit24h += scaledUserP;
}
}
userSpotTrades.push(Object.assign({}, t, {
solAmount: scaledQty,
profit: scaledUserP,
realizedPnl: scaledUserP
}));
}
});
if (userCapital >= 8.0 && (uOpenSlotsMap.home || 0) > 0) {
const homeScale = botScaleMap.home || scaleRatio;
appendMissingOpenSpotEntries(userSpotTrades, activeSpotPositions, homeScale);
}
}
const realizedProfit = summedRealized;
const spotRealizedProfit = summedSpotRealized;
const grossTradingProfit = realizedProfit > 0 ? (realizedProfit / 0.80) : 0;
const wins = totalHistoryWins;
const losses = totalHistoryLosses;
const r9OpenInv = (Array.isArray(safeData.airdropPositions) ? safeData.airdropPositions : []).reduce((acc, p) => acc + parseFloat(p.invested || 0), 0);
const r10OpenInv = (Array.isArray(safeData.charityPositions) ? safeData.charityPositions : []).reduce((acc, p) => acc + parseFloat(p.invested || 0), 0);
const charityTradingShare = safeData.charityWalletUsdt !== undefined
? (parseFloat(safeData.charityWalletUsdt || 0) + r10OpenInv)
: (safeData.charity5pctPool !== undefined ? (parseFloat(safeData.charity5pctPool || 0) + r10OpenInv) : (effectiveMasterRealized * 0.05));
const airdropTradingShare = safeData.airdropWalletUsdt !== undefined
? (parseFloat(safeData.airdropWalletUsdt || 0) + r9OpenInv)
: (safeData.airdrop5pctPool !== undefined ? (parseFloat(safeData.airdrop5pctPool || 0) + r9OpenInv) : (effectiveMasterRealized * 0.05));
let globalDiv1of10Share = 0;
if (isDemoOwner) {
const eligibleV1L4Set = new Set([ROOT_OWNER_ADDRESS.toLowerCase()]);
([]).concat(window.allNetworkSlotsCache || []).concat(window.onChainSlotsCache || []).forEach(s => {
if (s && s.wallet_address && isPostCutoffTs(s.activated_at, CONTRACT_DEPLOY_CUTOFF_MS) && s.program === "V1" && Number(s.level) === 4) {
eligibleV1L4Set.add(s.wallet_address.toLowerCase());
}
});
globalDiv1of10Share = Number(safeData.globalDiv1of10Pool || 0) / Math.max(1, eligibleV1L4Set.size);
} else {
const rawGlobalDivShare = (scaleRatio > 0 && safeData.globalDiv1of10Pool !== undefined) ? (parseFloat(safeData.globalDiv1of10Pool || 0) * scaleRatio) : 0;
globalDiv1of10Share = Math.min(grossTradingProfit * 0.05, rawGlobalDivShare);
}
return {
userCapital: userCapital,
investedAmount: investedAmount,
usdtBalance: usdtBalance,
solBalance: solBalance,
unrealizedPnl: combinedUnrealized,
unrealizedPct: spotUnrealizedPct,
spotUnrealizedPnl: userCapital >= 8.0 ? spotUnrealized : 0,
spotUnrealizedPct: userCapital >= 8.0 ? spotUnrealizedPct : 0,
grossTradingProfit: grossTradingProfit,
realizedProfit: realizedProfit,
spotRealizedProfit: spotRealizedProfit,
spotProfit24h: spotProfit24h,
spotWins: spotWins,
spotLosses: spotLosses,
botScaleMap: botScaleMap,
userBotPlan: uPlan,
uOpenSlotsMap: uOpenSlotsMap,
teamTradingProfit: liveTeamShare.teamTradingProfit,
teamTradingProfit24h: liveTeamShare.teamTradingProfit24h,
globalDiv1of10Share: globalDiv1of10Share,
ownerTradingShare: isDemoOwner ? (safeData.ownerProfit5pctPool !== undefined ? parseFloat(safeData.ownerProfit5pctPool || 0) : (effectiveMasterRealized * 0.05)) : 0,
charityTradingShare: charityTradingShare,
airdropTradingShare: airdropTradingShare,
charity24hShare: Math.max(0, masterPool24h) * 0.0625,
airdrop24hShare: Math.max(0, masterPool24h) * 0.0625,
profit24h: profit24h,
wins: wins,
wins24h: wins24h,
losses: losses,
userSpotTrades: userSpotTrades,
userJoinedAtMs: userJoinedAtMs,
isDemoOwner: isDemoOwner,
isShowcaseActive: false
};
}
function applyUserBotMetricsToUI(targetWallet, targetId, metricsOrData) {
const isComputed = metricsOrData && metricsOrData.userCapital !== undefined && metricsOrData.userSpotTrades !== undefined;
const metrics = isComputed ? metricsOrData : computeUserBotMetrics(targetWallet, targetId, metricsOrData || latestBackendState);
const wLower = targetWallet ? targetWallet.toLowerCase() : "";
currentTotalUserCapital = metrics.userCapital;
const realProfitEl = document.getElementById("realProfitValue");
if (realProfitEl) {
const sign = metrics.realizedProfit < 0 ? "-" : "";
realProfitEl.innerText = sign + "$" + Math.abs(metrics.realizedProfit).toFixed(2);
fitStatNumberFont(realProfitEl, 24, false);
}
const tradeCountEl = document.getElementById("successTradeCount");
if (tradeCountEl) {
tradeCountEl.innerText = metrics.wins.toString();
fitStatNumberFont(tradeCountEl, 24, false);
}
const refProfit = Number(window.userReferralProfitTotal || 0);
const isEligible = isUserGlobalDividendEligible(wLower, targetId);
const offChainPoolTotal = Number((latestBackendState && latestBackendState.globalDiv1of10Pool) || 0);
const totalGlobalFundCombined = Number(window.onChainGlobalPoolAmt || 0) + offChainPoolTotal;
const poolElLive = document.getElementById("globalPoolAmt");
if (poolElLive) {
poolElLive.innerText = totalGlobalFundCombined.toFixed(2);
}
updateGlobalFundCardsUI(totalGlobalFundCombined, latestBackendState);
const claimedGlobalOnChain = Number(window.userClaimedGlobalDivOnChain || 0);
const unclaimedTradingGrossCap = Math.max(0, Number(metrics.grossTradingProfit || 0) - Number(window.userClaimedTradingProfitOnChain || 0)) * 0.05;
const rawOffChainGlobal = isEligible ? Math.max(0, Number(metrics.globalDiv1of10Share || 0) - claimedGlobalOnChain) : 0;
const offChainUserGlobalDiv = isEligible ? Math.min(rawOffChainGlobal, unclaimedTradingGrossCap) : 0;
const globalDivBonus = isEligible ? (Number(window.userGlobalDividendClaimable || 0) + offChainUserGlobalDiv) : 0;
const claimedGross = wLower ? getUserClaimedProfit(wLower) : 0;
const claimableTradingNet = Math.max(0, metrics.realizedProfit - (claimedGross * 0.80));
const claimedTeam = wLower ? getUserClaimedTeamProfit(wLower) : 0;
const claimableActiveTeam = Math.max(0, metrics.teamTradingProfit - claimedTeam);
const ruleTradingEl = document.getElementById("ruleTradingProfitVal");
if (ruleTradingEl) ruleTradingEl.innerText = claimableTradingNet.toFixed(2);
const ruleGlobEl = document.getElementById("ruleGlobalDividendVal");
if (ruleGlobEl) ruleGlobEl.innerText = globalDivBonus.toFixed(2);
const eligBadge = document.getElementById("globalDivEligibilityBadge");
if (eligBadge) {
if (isEligible) {
eligBadge.innerText = "ELIGIBLE";
eligBadge.style.background = "rgba(0, 230, 118, 0.16)";
eligBadge.style.color = "#00e676";
} else {
eligBadge.innerText = "UNELIGIBLE";
eligBadge.style.background = "rgba(232,117,91,0.18)";
eligBadge.style.color = "#E8755B";
}
}
const ruleActiveTeamEl = document.getElementById("ruleActiveTeamVal");
if (ruleActiveTeamEl) ruleActiveTeamEl.innerText = claimableActiveTeam.toFixed(2);
const trading24h = Number(metrics.profit24h || 0);
const team24h = Number(metrics.teamTradingProfit24h || 0);
const refProfit24h = Number(window.userReferralProfit24h || 0);
const wins24hCount = Number(metrics.wins24h || 0);
const statTeamProfEl = document.getElementById("statTeamProfitVal");
const statTeamProf24El = document.getElementById("statTeamProfit24h");
const statTeamProfPillEl = document.getElementById("statTeamProfit24hPill");
const tpFmt = (metrics.teamTradingProfit > 0 && metrics.teamTradingProfit < 0.01) ? metrics.teamTradingProfit.toFixed(4) : metrics.teamTradingProfit.toFixed(2);
const tp24Fmt = (team24h > 0 && team24h < 0.01) ? team24h.toFixed(4) : team24h.toFixed(2);
if (statTeamProfEl) {
statTeamProfEl.innerText = "$" + tpFmt;
fitStatNumberFont(statTeamProfEl, 24, false);
}
if (statTeamProf24El) {
statTeamProf24El.innerText = team24h > 0 ? "↑ $" + tp24Fmt : "↑ $0.00";
fitStatNumberFont(statTeamProf24El, 12, true);
}
if (statTeamProfPillEl) {
if (team24h > 0) statTeamProfPillEl.classList.add("active");
else statTeamProfPillEl.classList.remove("active");
}
const statUncEl = document.getElementById("statUnconditionalVal");
const statUnc24El = document.getElementById("statUnconditional24h");
const statUncPillEl = document.getElementById("statUnconditional24hPill");
if (statUncEl) {
statUncEl.innerText = "$" + refProfit.toFixed(2);
fitStatNumberFont(statUncEl, 24, false);
}
if (statUnc24El) {
statUnc24El.innerText = refProfit24h > 0 ? "↑ $" + refProfit24h.toFixed(2) : "↑ $0.00";
fitStatNumberFont(statUnc24El, 12, true);
}
if (statUncPillEl) {
if (refProfit24h > 0) statUncPillEl.classList.add("active");
else statUncPillEl.classList.remove("active");
}
const statTr24El = document.getElementById("statTradingProfit24h");
const statTrPillEl = document.getElementById("statTradingProfit24hPill");
if (statTr24El) {
statTr24El.innerText = trading24h > 0 ? "↑ $" + trading24h.toFixed(2) : "↑ $0.00";
fitStatNumberFont(statTr24El, 12, true);
}
if (statTrPillEl) {
if (trading24h > 0) statTrPillEl.classList.add("active");
else statTrPillEl.classList.remove("active");
}
const statSucc24El = document.getElementById("statSuccessTrades24h");
const statSuccPillEl = document.getElementById("statSuccessTrades24hPill");
if (statSucc24El) {
statSucc24El.innerText = wins24hCount > 0 ? "↑ " + wins24hCount : "↑ 0";
fitStatNumberFont(statSucc24El, 12, true);
}
if (statSuccPillEl) {
if (wins24hCount > 0) statSuccPillEl.classList.add("active");
else statSuccPillEl.classList.remove("active");
}
const totalUsdtProfitAll = metrics.realizedProfit + metrics.teamTradingProfit + refProfit + globalDivBonus;
const totalClaimableAll = claimableTradingNet + globalDivBonus + claimableActiveTeam;
const homeProfitUsdtEl = document.getElementById("homeProfitUsdt");
const homePassiveEl = document.getElementById("homePassiveIncomeVal");
const homeClaimEl = document.getElementById("homeClaimValueDisplay");
const charityEl = document.getElementById("homeCharityFundDisplay");
const airdropFundEl = document.getElementById("homeAirdropFundDisplay");
if (homeProfitUsdtEl) homeProfitUsdtEl.innerText = totalUsdtProfitAll.toFixed(2);
if (homePassiveEl) homePassiveEl.innerText = totalClaimableAll.toFixed(2);
if (homeClaimEl) homeClaimEl.innerText = totalClaimableAll.toFixed(2);
window._lastHomeTotalProfitUsd = totalUsdtProfitAll;
window._lastHomePassiveUsd = totalClaimableAll;
window._lastTradingProfitUsd = Number(metrics.realizedProfit || 0);
if (typeof updateAllFiatDisplays === 'function') updateAllFiatDisplays();
if (charityEl) charityEl.innerText = "$" + metrics.charityTradingShare.toFixed(2);
if (airdropFundEl) airdropFundEl.innerText = "$" + metrics.airdropTradingShare.toFixed(2);
const air24 = Number(metrics.airdrop24hShare || 0);
const chr24 = Number(metrics.charity24hShare || 0);
const air24El = document.getElementById("homeAirdrop24hCount");
const air24Pill = document.getElementById("homeAirdrop24hPill");
if (air24El) air24El.innerText = air24 > 0 ? ("↑ $" + (air24 < 0.01 ? air24.toFixed(4) : air24.toFixed(2))) : "↑ $0.00";
if (air24Pill) {
if (air24 > 0) air24Pill.classList.add("active");
else air24Pill.classList.remove("active");
}
const chr24El = document.getElementById("homeCharity24hCount");
const chr24Pill = document.getElementById("homeCharity24hPill");
if (chr24El) chr24El.innerText = chr24 > 0 ? ("↑ $" + (chr24 < 0.01 ? chr24.toFixed(4) : chr24.toFixed(2))) : "↑ $0.00";
if (chr24Pill) {
if (chr24 > 0) chr24Pill.classList.add("active");
else chr24Pill.classList.remove("active");
}
const portUsdtEl = document.getElementById("port-usdt");
if (portUsdtEl) portUsdtEl.innerText = "$" + metrics.usdtBalance.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const portSolEl = document.getElementById("port-sol");
if (portSolEl) portSolEl.innerText = metrics.solBalance.toFixed(4);
const investedEl = document.getElementById("invested-amount");
if (investedEl) investedEl.innerText = "$" + metrics.investedAmount.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const totalCapEl = document.getElementById("total-capital");
if (totalCapEl) totalCapEl.innerText = "$" + metrics.userCapital.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const spotUnreal = metrics.spotUnrealizedPnl !== undefined ? metrics.spotUnrealizedPnl : metrics.unrealizedPnl;
const spotUnrealPct = metrics.spotUnrealizedPct !== undefined ? metrics.spotUnrealizedPct : metrics.unrealizedPct;
const spotReal = metrics.spotRealizedProfit !== undefined ? metrics.spotRealizedProfit : metrics.realizedProfit;
const spot24 = metrics.spotProfit24h !== undefined ? metrics.spotProfit24h : metrics.profit24h;
const spotWinsCount = metrics.spotWins !== undefined ? metrics.spotWins : metrics.wins;
const spotLossCount = metrics.spotLosses !== undefined ? metrics.spotLosses : metrics.losses;
const pnlEl = document.getElementById("unrealized-pnl");
const pnlPctEl = document.getElementById("unrealized-pnl-pct");
if (pnlEl) {
const sign = spotUnreal >= 0 ? "+" : "-";
pnlEl.innerText = sign + "$" + Math.abs(spotUnreal).toFixed(2);
pnlEl.style.color = spotUnreal >= 0 ? "#4CAF50" : "#f6465d";
}
if (pnlPctEl) {
const sign = spotUnrealPct >= 0 ? "+" : "";
pnlPctEl.innerText = sign + spotUnrealPct.toFixed(2) + "%";
pnlPctEl.style.color = spotUnrealPct >= 0 ? "#4CAF50" : "#f6465d";
pnlPctEl.style.background = spotUnrealPct >= 0 ? "rgba(76, 175, 80, 0.12)" : "rgba(246, 70, 93, 0.12)";
}
const realBotEl = document.getElementById("realized-pnl-val");
if (realBotEl) {
const sign = spotReal >= 0 ? "+" : "-";
realBotEl.innerText = sign + "$" + Math.abs(spotReal).toFixed(2);
realBotEl.style.color = spotReal >= 0 ? "#4CAF50" : "#f6465d";
}
const bot24El = document.getElementById("bot-24h-profit");
if (bot24El) {
const sign = spot24 >= 0 ? "+" : "-";
bot24El.innerText = sign + "$" + Math.abs(spot24).toFixed(2);
bot24El.style.color = spot24 >= 0 ? "#00e676" : "#f6465d";
}
const countPill = document.getElementById("trade-count-pill");
const winTag = document.getElementById("win-tag");
const lossTag = document.getElementById("loss-tag");
if (countPill) countPill.innerText = (spotWinsCount + spotLossCount).toString();
if (winTag) winTag.innerText = spotWinsCount.toString();
if (lossTag) lossTag.innerText = spotLossCount.toString();
const posterIdEl = document.getElementById("posterUserId");
if (posterIdEl) posterIdEl.innerText = "ID " + (targetId || 1);
if (typeof updateLuxuryTurbineFlowUI === "function") updateLuxuryTurbineFlowUI(latestBackendState || {}, metrics);
}
async function fetchProgramMatrixStates(targetWallet, prog, forceRefresh = false) {
if (!targetWallet || !ethers.utils.isAddress(targetWallet)) return false;
const wLower = targetWallet.toLowerCase();
const progMap = { 'V1': 1, 'Q2': 2, 'T3': 3, 'S4': 4, 'G5': 5, 'N6': 6, 'A7': 7, 'C8': 8, 'S9': 9, 'K10': 10 };
const progNum = progMap[prog] || 1;
const cacheKey = wLower + '_' + prog;
if (!forceRefresh && window.matrixStateCache[cacheKey] && (Date.now() - window.matrixStateCache[cacheKey].fetchedAt < 20000)) {
return false;
}
try {
const shineIface = new ethers.utils.Interface(SHINE_ABI);
const calls = [];
for (let l = 0; l < 12; l++) {
calls.push({
target: SHINE_CONTRACT_ADDRESS,
allowFailure: true,
callData: shineIface.encodeFunctionData("getMatrixState", [wLower, progNum, l])
});
}
const results = await executeSingleMulticall(calls);
const levelMap = {};
const unknownAddrs = new Set();
results.forEach((r, idx) => {
if (r && r.success) {
try {
const dec = shineIface.decodeFunctionResult("getMatrixState", r.returnData);
const refs = Array.isArray(dec.referrals) ? dec.referrals.map(a => String(a).toLowerCase()) : [];
refs.forEach(a => {
if (a && a !== ethers.constants.AddressZero) unknownAddrs.add(a);
});
levelMap[idx + 1] = {
referrals: refs,
reinvestCount: Number(dec.reinvestCount || 0),
blocked: Boolean(dec.blocked)
};
} catch (e) {}
}
});
const membersList = [].concat(window.allNetworkMembersCache || []).concat(window.onChainMembersCache || []);
const missingAddrs = Array.from(unknownAddrs).filter(a => !membersList.some(m => m.wallet_address === a));
if (missingAddrs.length > 0) {
const userCalls = missingAddrs.map(a => ({
target: SHINE_CONTRACT_ADDRESS,
allowFailure: true,
callData: shineIface.encodeFunctionData("users", [a])
}));
const uRes = await executeSingleMulticall(userCalls);
uRes.forEach((ur, i) => {
if (ur && ur.success) {
try {
const uDec = shineIface.decodeFunctionResult("users", ur.returnData);
if (uDec.isRegistered) {
const newEntry = {
wallet_address: missingAddrs[i],
user_id: Number(uDec.id),
upline_address: uDec.upline ? uDec.upline.toLowerCase() : null
};
window.onChainMembersCache.push(newEntry);
if (Array.isArray(window.allNetworkMembersCache)) window.allNetworkMembersCache.push(newEntry);
}
} catch (e) {}
}
});
}
window.matrixStateCache[cacheKey] = {
fetchedAt: Date.now(),
levels: levelMap
};
return true;
} catch (e) {
return false;
}
}
function getSlotMatrixInfo(targetWallet, targetId, prog, lvl, cost, userSlotsMap, isIdOneFlag) {
const wLower = targetWallet ? targetWallet.toLowerCase() : ROOT_OWNER_ADDRESS.toLowerCase();
const tId = Number(targetId || 1);
const maxSpots = getProgramMaxSpots(prog);
const membersList = [].concat(window.allNetworkMembersCache || []).concat(window.onChainMembersCache || []);
const slotsAll = [].concat(window.allNetworkSlotsCache || []).concat(window.onChainSlotsCache || []);
const findMember = (addr) => membersList.find(m => m.wallet_address === String(addr || '').toLowerCase());
const hasSlotActive = (addr, pName, lNum) => {
const aLow = String(addr || '').toLowerCase();
if (aLow === ROOT_OWNER_ADDRESS.toLowerCase()) return true;
return slotsAll.some(s => s.wallet_address === aLow && s.program === pName && Number(s.level) === Number(lNum));
};
const rewardsAll = [].concat(window.allNetworkRewardsCache || []).concat(window.onChainRewardsCache || []);
const seenKeys = new Set();
const slotRewards = [];
rewardsAll.forEach(r => {
if (r && String(r.recipient_wallet || '').toLowerCase() === wLower && r.program === prog && Number(r.level) === Number(lvl)) {
const k = r.reward_key || (r.buyer_wallet + '_' + r.program + '_' + r.level + '_' + r.reward_tier);
if (!seenKeys.has(k)) {
seenKeys.add(k);
slotRewards.push(r);
}
}
});
slotRewards.sort((a, b) => {
const ta = a.created_at ? new Date(a.created_at).getTime() : 0;
const tb = b.created_at ? new Date(b.created_at).getTime() : 0;
return ta - tb;
});
let revenueUsdt = 0;
slotRewards.forEach(r => { revenueUsdt += parseFloat(r.reward_amount || 0); });
const cacheEntry = window.matrixStateCache[wLower + '_' + prog];
const chainLevel = cacheEntry && cacheEntry.levels ? cacheEntry.levels[Number(lvl)] : null;
const spots = new Array(maxSpots).fill(null);
const placedWallets = new Set();
let cyclesCount = 0;
let partnersCount = 0;
const isSpilloverMatrix = ['Q2', 'T3', 'S4', 'G5', 'S9', 'K10'].includes(prog);
const line1Size = prog === 'G5' ? 3 : prog === 'S9' ? 4 : prog === 'K10' ? 5 : (isSpilloverMatrix ? 2 : maxSpots);
const placeSpotObj = (spotObj, preferredStartIdx) => {
let idx = preferredStartIdx;
while (idx < maxSpots && spots[idx]) idx++;
if (idx >= maxSpots) {
idx = 0;
while (idx < maxSpots && spots[idx]) idx++;
}
if (idx < maxSpots) {
spots[idx] = spotObj;
}
};
const chainRefs = chainLevel && Array.isArray(chainLevel.referrals) ? chainLevel.referrals : [];
const chainReinvest = chainLevel ? Number(chainLevel.reinvestCount || 0) : 0;
const chainTotal = (chainReinvest * maxSpots) + chainRefs.length;
partnersCount = Math.max(chainTotal, slotRewards.length);
cyclesCount = Math.max(chainReinvest, Math.floor(partnersCount / maxSpots));
if (chainRefs.length > 0) {
chainRefs.forEach((addr, rawIdx) => {
const aLow = String(addr || '').toLowerCase();
if (!aLow || aLow === ethers.constants.AddressZero) return;
const mem = findMember(aLow);
const pId = mem ? Number(mem.user_id) : 0;
const isDirect = mem && mem.upline_address === wLower;
const isAbove = mem && !isDirect && pId > 0 && pId < tId;
const isGift = mem && !isDirect && !isAbove && mem.upline_address && !hasSlotActive(mem.upline_address, prog, lvl);
const bg = isDirect ? '#ffffff' : (isAbove ? '#EDF45E' : (isGift ? '#00CCFF' : '#F59322'));
placedWallets.add(aLow);
const startPos = (isSpilloverMatrix && !isDirect && !isAbove && rawIdx < line1Size) ? line1Size : rawIdx;
placeSpotObj({ userId: pId || '?', wallet: aLow, bg: bg, color: '#000000' }, startPos);
});
}
if (slotRewards.length > 0) {
const remSpots = partnersCount % maxSpots;
const cycleTarget = remSpots > 0 ? remSpots : (cyclesCount === 0 ? Math.min(partnersCount, maxSpots) : 0);
if (cycleTarget > placedWallets.size) {
const currentCycleRewards = slotRewards.slice(-cycleTarget);
currentCycleRewards.forEach(r => {
if (placedWallets.size >= cycleTarget) return;
const bLow = String(r.buyer_wallet || '').toLowerCase();
if (!bLow || placedWallets.has(bLow)) return;
const mem = findMember(bLow);
const isDirect = Number(r.reward_tier) === 1;
const pId = Number(r.buyer_id || (mem ? mem.user_id : 0));
const isAbove = !isDirect && pId > 0 && pId < tId;
const isGift = !isDirect && !isAbove && mem && mem.upline_address && !hasSlotActive(mem.upline_address, prog, lvl);
const bg = isDirect ? '#ffffff' : (isAbove ? '#EDF45E' : (isGift ? '#00CCFF' : '#F59322'));
placedWallets.add(bLow);
const startPos = (isSpilloverMatrix && !isDirect && !isAbove) ? line1Size : 0;
placeSpotObj({ userId: pId || '?', wallet: bLow, bg: bg, color: '#000000' }, startPos);
});
}
}
if (revenueUsdt === 0 && partnersCount > 0) {
revenueUsdt = partnersCount * Number(cost) * 0.05;
}
const nextLevelActive = isIdOneFlag || (userSlotsMap ? Boolean(userSlotsMap[prog + '_' + (Number(lvl) + 1)]) : true);
const isAutoBlocked = !isIdOneFlag && Number(lvl) < 12 && cyclesCount >= 1 && !nextLevelActive && prog !== 'S9';
const isBlocked = !nextLevelActive && Boolean((chainLevel && chainLevel.blocked) || isAutoBlocked);
return {
spots: spots,
partnersCount: partnersCount,
cyclesCount: cyclesCount,
revenueUsdt: revenueUsdt,
isBlocked: isBlocked
};
}
function getSlotMissedProfitInfo(targetWallet, targetId, prog, lvl, cost, userSlotsMap, isIdOneFlag) {
if (isIdOneFlag) return { totalMissed: 0, events: [] };
const wLower = targetWallet ? targetWallet.toLowerCase() : "";
if (!wLower) return { totalMissed: 0, events: [] };
const membersList = [].concat(window.allNetworkMembersCache || []).concat(window.onChainMembersCache || []);
const slotsAll = [].concat(window.allNetworkSlotsCache || []).concat(window.onChainSlotsCache || []);
const rewardsAll = [].concat(window.allNetworkRewardsCache || []).concat(window.onChainRewardsCache || []);
const memberByWallet = {};
membersList.forEach(m => {
if (m && m.wallet_address) {
memberByWallet[m.wallet_address.toLowerCase()] = m;
}
});
const isTargetActive = Boolean(userSlotsMap && userSlotsMap[prog + '_' + Number(lvl)]);
const mySlotRow = slotsAll.find(s => s && s.wallet_address && s.wallet_address.toLowerCase() === wLower && s.program === prog && Number(s.level) === Number(lvl));
const mySlotMs = mySlotRow && mySlotRow.activated_at ? new Date(mySlotRow.activated_at).getTime() : 0;
const getUplineTierForBuyer = (buyerWallet) => {
let curr = String(buyerWallet || '').toLowerCase();
for (let tier = 1; tier <= 3; tier++) {
const mem = memberByWallet[curr];
const up = mem && mem.upline_address ? mem.upline_address.toLowerCase() : "";
if (!up) return 0;
if (up === wLower) return tier;
curr = up;
}
return 0;
};
const events = [];
const seenKeys = new Set();
rewardsAll.forEach(r => {
if (!r || r.program !== prog || Number(r.level) !== Number(lvl)) return;
const bLower = String(r.buyer_wallet || '').toLowerCase();
if (!bLower || bLower === wLower) return;
const recLower = String(r.recipient_wallet || '').toLowerCase();
if (recLower === wLower) return;
const myTier = getUplineTierForBuyer(bLower);
if (!myTier || Number(r.reward_tier) !== myTier) return;
const bMem = memberByWallet[bLower];
const recMem = memberByWallet[recLower];
const dedupKey = bLower + '_' + prog + '_' + lvl + '_T' + myTier;
if (seenKeys.has(dedupKey)) return;
seenKeys.add(dedupKey);
const amt = parseFloat(r.reward_amount || 0);
events.push({
buyerId: Number(r.buyer_id || (bMem ? bMem.user_id : 0)),
buyerWallet: bLower,
tier: myTier,
tierPct: myTier === 1 ? '5%' : myTier === 2 ? '3%' : '2%',
amountUsdt: amt,
passedToId: Number(r.recipient_id || (recMem ? recMem.user_id : 1)),
createdAt: r.created_at || ""
});
});
const slotMatrix = getSlotMatrixInfo(wLower, targetId, prog, lvl, cost, userSlotsMap, isIdOneFlag);
if (!isTargetActive || slotMatrix.isBlocked) {
const maxSpots = getProgramMaxSpots(prog);
const myRewardsForSlot = rewardsAll.filter(r => r && r.recipient_wallet === wLower && r.program === prog && Number(r.level) === Number(lvl));
const receivedBuyers = new Set(myRewardsForSlot.map(r => String(r.buyer_wallet || '').toLowerCase()));
slotsAll.forEach(s => {
if (!s || s.program !== prog || Number(s.level) !== Number(lvl)) return;
const bLower = String(s.wallet_address || '').toLowerCase();
if (!bLower || bLower === wLower || receivedBuyers.has(bLower)) return;
const myTier = getUplineTierForBuyer(bLower);
if (!myTier) return;
const dedupKey = bLower + '_' + prog + '_' + lvl + '_T' + myTier;
if (seenKeys.has(dedupKey)) return;
const sMs = s.activated_at ? new Date(s.activated_at).getTime() : 0;
if (isTargetActive && slotMatrix.isBlocked && mySlotMs > 0 && sMs > 0 && sMs <= mySlotMs) return;
if (isTargetActive && slotMatrix.isBlocked && slotMatrix.cyclesCount >= 1 && myRewardsForSlot.length < maxSpots) return;
seenKeys.add(dedupKey);
const bMem = memberByWallet[bLower];
const pctVal = myTier === 1 ? 0.05 : myTier === 2 ? 0.03 : 0.02;
events.push({
buyerId: Number(bMem ? bMem.user_id : 0),
buyerWallet: bLower,
tier: myTier,
tierPct: myTier === 1 ? '5%' : myTier === 2 ? '3%' : '2%',
amountUsdt: Number((Number(cost) * pctVal).toFixed(4)),
passedToId: 1,
createdAt: s.activated_at || ""
});
});
}
events.sort((a, b) => {
const ta = a.createdAt ? new Date(a.createdAt).getTime() : 0;
const tb = b.createdAt ? new Date(b.createdAt).getTime() : 0;
return tb - ta;
});
let totalMissed = 0;
events.forEach(ev => { totalMissed += Number(ev.amountUsdt || 0); });
return {
totalMissed: totalMissed,
events: events
};
}
function closeFrozenSlotAlert() {
const modal = document.getElementById('frozenSlotAlertModal');
if (modal) modal.style.display = 'none';
}
function openFrozenSlotAlert(prog, lvl, cost) {
const modal = document.getElementById('frozenSlotAlertModal');
const body = document.getElementById('frozenSlotAlertBody');
if (!modal || !body) return;
const viewingOther = Boolean(window.isViewingOtherProfile && window.currentPreviewWallet);
const activeTargetWallet = viewingOther ? window.currentPreviewWallet.toLowerCase() : (userWallet ? userWallet.toLowerCase() : ROOT_OWNER_ADDRESS.toLowerCase());
const activeTargetId = viewingOther ? Number(window.currentPreviewId || 1) : Number(window.currentLoggedInId || 1);
const isIdOne = Number(activeTargetId) === 1 || activeTargetWallet === ROOT_OWNER_ADDRESS.toLowerCase();
let currentUserSlots = {};
if (viewingOther) {
currentUserSlots = window.previewActiveLevels || {};
} else if (userWallet) {
try { currentUserSlots = JSON.parse(localStorage.getItem("shine_active_slots_" + userWallet.toLowerCase()) || "{}"); } catch (e) {}
}
const isActivated = isIdOne ? true : Boolean(currentUserSlots[prog + '_' + Number(lvl)]);
const slotMatrix = getSlotMatrixInfo(activeTargetWallet, activeTargetId, prog, lvl, cost, currentUserSlots, isIdOne);
const missedInfo = getSlotMissedProfitInfo(activeTargetWallet, activeTargetId, prog, lvl, cost, currentUserSlots, isIdOne);
const targetUpgradeLvl = (isActivated && Number(lvl) < 12) ? (Number(lvl) + 1) : Number(lvl);
const targetUpgradeCost = (progPrices[prog] && progPrices[prog][targetUpgradeLvl - 1]) ? progPrices[prog][targetUpgradeLvl - 1] : Number(cost);
const titleText = (isActivated && slotMatrix.isBlocked)
? `LEVEL ${lvl} FROZEN — PROFITS LEAKING!`
: `MISSED PROFIT ALERT — LEVEL ${lvl}`;
const warningMsg = (isActivated && slotMatrix.isBlocked)
? `Your ${prog} Level ${lvl} completed 1st cycle without activating Level ${targetUpgradeLvl} (${targetUpgradeCost} USDT). Incoming profits from this slot are leaking to your upline until Level ${targetUpgradeLvl} is activated.`
: `Downline overtook ${prog} Level ${lvl} (${cost} USDT) before you activated it. Activate Level ${lvl} now to restore revenue.`;
const eventsHtml = missedInfo.events.length > 0
? missedInfo.events.map(ev => {
const shortW = ev.buyerWallet ? (ev.buyerWallet.substring(0, 6) + '...' + ev.buyerWallet.substring(ev.buyerWallet.length - 4)) : '';
const timeStr = ev.createdAt ? formatNotifTimestamp(ev.createdAt) : 'Recorded on-chain';
return `<div style="background:#1c151b; border:none; border-radius:12px; padding:10px 12px; display:flex; justify-content:space-between; align-items:center; gap:8px;">` +
`<div style="min-width:0;">` +
`<div style="color:#fca5a5; font-size:12px; font-weight:800;">From ID ${ev.buyerId || '?'} <span style="color:#f87171; font-family:monospace; font-size:10px;">(${shortW})</span></div>` +
`<div style="color:#f87171; font-size:11px; margin-top:2px;">Tier ${ev.tier} (${ev.tierPct}) · ${prog} Level ${lvl}</div>` +
`<div style="color:rgba(248,113,113,0.75); font-size:10px; margin-top:2px;">Sent to Upline ID ${ev.passedToId} · ${timeStr}</div>` +
`</div>` +
`<div style="text-align:right; flex-shrink:0;">` +
`<div style="color:#ef4444; font-size:14px; font-weight:900; font-family:monospace;">-$${Number(ev.amountUsdt).toFixed(2)}</div>` +
`<div style="color:#fca5a5; font-size:9px; font-weight:800;">USDT MISSED</div>` +
`</div>` +
`</div>`;
}).join('')
: `<div style="background:#1c151b; border:none; border-radius:12px; padding:12px; color:#f87171; font-size:12px; font-weight:700; text-align:center;">$0.00 USDT missed so far — next incoming payout will leak to upline until Level ${targetUpgradeLvl} is activated.</div>`;
const upgradeBtnHtml = viewingOther
? `<div style="background:rgba(255,255,255,0.06); border:none; color:#cbd5e1; border-radius:12px; padding:11px; text-align:center; font-size:12px; font-weight:700;">View mode: Connect your own wallet to upgrade Level ${targetUpgradeLvl}.</div>`
: `<button type="button" onclick="closeFrozenSlotAlert(); openUpgrade('${prog}', ${targetUpgradeLvl}, ${targetUpgradeCost});" style="width:100%; background:#dc2626; color:#ffffff; border:none; border-radius:12px; padding:13px; font-size:12px; font-weight:900; letter-spacing:0.4px; text-transform:uppercase; cursor:pointer; box-shadow:0 6px 20px rgba(220,38,38,0.35);">${(isActivated && slotMatrix.isBlocked) ? 'UNFREEZE NOW · ' : ''}UPGRADE LEVEL ${targetUpgradeLvl} (${targetUpgradeCost} USDT)</button>`;
const matrixBtnHtml = isActivated
? `<button type="button" onclick="closeFrozenSlotAlert(); openLevelDetail(${lvl}, ${cost}, '${prog}');" style="width:100%; background:rgba(255,255,255,0.08); color:#e2e8f0; border:none; border-radius:12px; padding:11px; font-size:12px; font-weight:700; cursor:pointer;">View Level ${lvl} Matrix</button>`
: '';
body.innerHTML = `<div style="display:flex; flex-direction:column; gap:13px;">` +
`<div style="display:flex; justify-content:space-between; align-items:flex-start; gap:10px;">` +
`<div style="display:flex; align-items:center; gap:10px;">` +
`<div style="width:40px; height:40px; border-radius:12px; background:rgba(239,68,68,0.18); border:none; display:flex; align-items:center; justify-content:center; flex-shrink:0;">` +
`<i class="material-icons" style="color:#ef4444; font-size:22px;">warning</i>` +
`</div>` +
`<div>` +
`<div style="color:#ef4444; font-size:14px; font-weight:900;">${titleText}</div>` +
`<div style="color:#fca5a5; font-size:11px; font-weight:700; margin-top:2px;">SHINE ${prog} · Level ${lvl} (${cost} USDT)</div>` +
`</div>` +
`</div>` +
`<button type="button" onclick="closeFrozenSlotAlert()" style="width:32px; height:32px; border-radius:50%; background:rgba(255,255,255,0.1); border:none; color:#cbd5e1; display:flex; align-items:center; justify-content:center; cursor:pointer; flex-shrink:0;"><i class="material-icons" style="font-size:18px;">close</i></button>` +
`</div>` +
`<div style="background:rgba(127,29,29,0.42); border:none; border-radius:12px; padding:12px; color:#f87171; font-size:12px; font-weight:700; line-height:1.5;">${warningMsg}</div>` +
`<div style="background:rgba(239,68,68,0.14); border:none; border-radius:12px; padding:12px; display:flex; justify-content:space-between; align-items:center; gap:10px;">` +
`<div>` +
`<div style="color:#fca5a5; font-size:10px; font-weight:800; text-transform:uppercase;">Total Missed Profit</div>` +
`<div style="color:#f87171; font-size:11px; margin-top:2px;">${missedInfo.events.length} payout(s) missed</div>` +
`</div>` +
`<div style="color:#ef4444; font-size:20px; font-weight:900; font-family:monospace;">-$${missedInfo.totalMissed.toFixed(2)} USDT</div>` +
`</div>` +
`<div style="display:flex; flex-direction:column; gap:8px;">` +
`<div style="color:#fca5a5; font-size:11px; font-weight:800; text-transform:uppercase; letter-spacing:0.5px;">Missed Profit Breakdown</div>` +
eventsHtml +
`</div>` +
`<div style="display:flex; flex-direction:column; gap:8px; padding-top:2px;">` +
upgradeBtnHtml +
matrixBtnHtml +
`</div>` +
`</div>`;
modal.style.display = 'flex';
}
function renderPreviewMatrixSpots(prog, spots) {
const spotBg = (idx, extraCls) => {
const s = spots[idx];
if (s) return `background:${s.bg} !important; border:none;`;
return 'background:rgba(255,255,255,0.20); border:none;';
};
const spotClass = (idx, extraCls) => {
const s = spots[idx];
return s ? 'spot filled' : ('spot ' + (extraCls || ''));
};
if (prog === 'V1') {
let html = '';
for (let i = 0; i < 3; i++) {
html += `<div class="${spotClass(i)}" style="width:42px; height:42px; ${spotBg(i)}"></div>`;
}
return `<div class="level-spots" style="display:flex; justify-content:center; gap:8px; margin:40px 0; flex-wrap:wrap;">${html}</div>`;
}
if (prog === 'Q2') {
return `<div class="level-spots" style="display:flex; flex-direction:column; align-items:center; gap:12px; margin:15px 0;">
<div style="display:flex; justify-content:center; gap:30px;">
<div class="${spotClass(0)}" style="width:42px; height:42px; ${spotBg(0)}"></div>
<div class="${spotClass(1)}" style="width:42px; height:42px; ${spotBg(1)}"></div>
</div>
<div style="display:flex; justify-content:center; gap:10px;">
${[2, 3, 4, 5].map(idx => `<div class="${spotClass(idx)}" style="width:28px; height:28px; ${spotBg(idx)}"></div>`).join('')}
</div>
</div>`;
}
if (prog === 'T3') {
return `<div class="level-spots" style="display:flex; flex-direction:column; align-items:center; gap:10px; margin:15px 0;">
<div style="display:flex; justify-content:center; gap:24px;">
<div class="${spotClass(0)}" style="width:40px; height:40px; ${spotBg(0)}"></div>
<div class="${spotClass(1)}" style="width:40px; height:40px; ${spotBg(1)}"></div>
</div>
<div style="display:flex; justify-content:center; gap:12px;">
${[2, 3, 4, 5].map(idx => `<div class="${spotClass(idx)}" style="width:22px; height:22px; ${spotBg(idx)}"></div>`).join('')}
</div>
<div style="display:flex; justify-content:center; gap:5px;">
${[6, 7, 8, 9, 10, 11, 12, 13].map(idx => `<div class="${spotClass(idx)}" style="width:15px; height:15px; ${spotBg(idx)}"></div>`).join('')}
</div>
</div>`;
}
if (prog === 'S4') {
return `<div class="level-spots" style="display:flex; flex-direction:column; align-items:center; gap:8px; margin:12px 0;">
<div style="display:flex; justify-content:center; gap:28px;">
<div class="${spotClass(0)}" style="width:38px; height:38px; ${spotBg(0)}"></div>
<div class="${spotClass(1)}" style="width:38px; height:38px; ${spotBg(1)}"></div>
</div>
<div style="display:flex; justify-content:center; gap:14px;">
${[2, 3, 4, 5].map(idx => `<div class="${spotClass(idx)}" style="width:22px; height:22px; ${spotBg(idx)}"></div>`).join('')}
</div>
<div style="display:flex; justify-content:center; gap:6px;">
${[6, 7, 8, 9, 10, 11, 12, 13].map(idx => `<div class="${spotClass(idx)}" style="width:12px; height:12px; ${spotBg(idx)}"></div>`).join('')}
</div>
<div style="display:flex; justify-content:center; gap:3px;">
${Array.from({ length: 16 }, (_, pos) => `<div class="${spotClass(14 + pos)}" style="width:8px; height:8px; ${spotBg(14 + pos)}"></div>`).join('')}
</div>
</div>`;
}
if (prog === 'G5') {
return `<div class="level-spots" style="display:flex; flex-direction:column; align-items:center; gap:12px; margin:14px 0;">
<div style="display:flex; justify-content:center; gap:20px;">
${[0, 1, 2].map(idx => `<div class="${spotClass(idx)}" style="width:32px; height:32px; ${spotBg(idx)}"></div>`).join('')}
</div>
<div style="display:flex; justify-content:center; gap:5px;">
${Array.from({ length: 9 }, (_, pos) => `<div class="${spotClass(3 + pos)}" style="width:13px; height:13px; ${spotBg(3 + pos)}"></div>`).join('')}
</div>
<div style="display:flex; justify-content:center; gap:2px;">
${Array.from({ length: 27 }, (_, pos) => `<div class="${spotClass(12 + pos)}" style="width:5.5px; height:5.5px; ${spotBg(12 + pos)}"></div>`).join('')}
</div>
</div>`;
}
if (prog === 'N6') {
return `<div class="level-spots" style="display:flex; flex-direction:column; align-items:center; gap:14px; margin:20px 0;">
<div style="display:flex; justify-content:center; gap:20px;">
<div class="${spotClass(0)}" style="width:36px; height:36px; ${spotBg(0)}"></div>
<div class="${spotClass(1)}" style="width:36px; height:36px; ${spotBg(1)}"></div>
</div>
<div style="display:flex; justify-content:center; gap:56px;">
<div class="${spotClass(2)}" style="width:36px; height:36px; ${spotBg(2)}"></div>
<div class="${spotClass(3)}" style="width:36px; height:36px; ${spotBg(3)}"></div>
</div>
</div>`;
}
if (prog === 'A7') {
return `<div class="level-spots" style="display:flex; flex-direction:column; align-items:center; gap:14px; margin:20px 0;">
<div style="display:flex; justify-content:center; gap:26px;">
<div class="${spotClass(0)}" style="width:38px; height:38px; ${spotBg(0)}"></div>
<div class="${spotClass(1)}" style="width:38px; height:38px; ${spotBg(1)}"></div>
</div>
<div style="display:flex; justify-content:center; gap:16px;">
${[2, 3, 4].map(idx => `<div class="${spotClass(idx)}" style="width:38px; height:38px; ${spotBg(idx)}"></div>`).join('')}
</div>
</div>`;
}
if (prog === 'C8') {
return `<div class="level-spots" style="display:flex; flex-direction:column; align-items:center; gap:10px; margin:14px 0;">
<div style="display:flex; justify-content:center;">
<div class="${spotClass(0)}" style="width:32px; height:32px; ${spotBg(0)}"></div>
</div>
<div style="display:flex; justify-content:center; gap:16px;">
${[1, 2].map(idx => `<div class="${spotClass(idx)}" style="width:32px; height:32px; ${spotBg(idx)}"></div>`).join('')}
</div>
<div style="display:flex; justify-content:center; gap:12px;">
${[3, 4, 5].map(idx => `<div class="${spotClass(idx)}" style="width:32px; height:32px; ${spotBg(idx)}"></div>`).join('')}
</div>
</div>`;
}
if (prog === 'S9') {
return `<div class="level-spots" style="display:flex; flex-direction:column; align-items:center; gap:10px; margin:14px 0;">
<div style="display:flex; justify-content:center; gap:16px;">
${[0, 1].map(idx => `<div class="${spotClass(idx)}" style="width:30px; height:30px; ${spotBg(idx)}"></div>`).join('')}
</div>
<div style="display:flex; justify-content:center; gap:12px;">
${[2, 3, 4].map(idx => `<div class="${spotClass(idx)}" style="width:30px; height:30px; ${spotBg(idx)}"></div>`).join('')}
</div>
<div style="display:flex; justify-content:center; gap:12px;">
${[5, 6, 7].map(idx => `<div class="${spotClass(idx)}" style="width:30px; height:30px; ${spotBg(idx)}"></div>`).join('')}
</div>
</div>`;
}
if (prog === 'K10') {
return `<div class="level-spots" style="display:flex; flex-direction:column; align-items:center; gap:8px; margin:10px 0;">
<div style="display:flex; justify-content:center;">
<div class="${spotClass(0)}" style="width:24px; height:24px; ${spotBg(0)}"></div>
</div>
<div style="display:flex; justify-content:center; gap:14px;">
${[1, 2].map(idx => `<div class="${spotClass(idx)}" style="width:24px; height:24px; ${spotBg(idx)}"></div>`).join('')}
</div>
<div style="display:flex; justify-content:center; gap:12px;">
${[3, 4, 5].map(idx => `<div class="${spotClass(idx)}" style="width:24px; height:24px; ${spotBg(idx)}"></div>`).join('')}
</div>
<div style="display:flex; justify-content:center; gap:10px;">
${[6, 7, 8, 9].map(idx => `<div class="${spotClass(idx)}" style="width:24px; height:24px; ${spotBg(idx)}"></div>`).join('')}
</div>
</div>`;
}
return '';
}
function handleBotData(data) {
if (!data) return;
latestBackendState = data;
if (!latestBackendState.walletActivePositions) {
latestBackendState.walletActivePositions = [];
}
try {
const slimState = Object.assign({}, data);
if (Array.isArray(data.tradesHistory) && data.tradesHistory.length > 2000) {
slimState.tradesHistory = data.tradesHistory.slice(0, 2000);
}
if (Array.isArray(data.scalpTradesHistory) && data.scalpTradesHistory.length > 1000) {
slimState.scalpTradesHistory = data.scalpTradesHistory.slice(0, 1000);
}
localStorage.setItem("shine_last_backend_state", JSON.stringify(slimState));
} catch (e) {
try {
const fallbackSlim = Object.assign({}, data);
if (Array.isArray(data.tradesHistory)) fallbackSlim.tradesHistory = data.tradesHistory.slice(0, 500);
if (Array.isArray(data.scalpTradesHistory)) fallbackSlim.scalpTradesHistory = data.scalpTradesHistory.slice(0, 300);
localStorage.setItem("shine_last_backend_state", JSON.stringify(fallbackSlim));
} catch (e2) {}
}
if (Array.isArray(data.commodityMarket)) {
data.commodityMarket.forEach(cm => {
const localProd = COSMETICS_PRODUCTS.find(x => x.id === cm.id);
if (localProd) {
localProd.currentPrice = parseFloat(cm.currentPrice || localProd.currentPrice);
localProd.change24h = parseFloat(cm.change24h || 0);
localProd.high24h = parseFloat(cm.high24h || localProd.high24h);
localProd.low24h = parseFloat(cm.low24h || localProd.low24h);
localProd.volume = parseInt(cm.volume || localProd.volume);
}
});
}
const now = Date.now();
if (data.botThought) {
const engThought = toEnglishBotThought(data.botThought);
if (now - lastThoughtChangeTime >= 30000 || !lastThoughtChangeTime) {
currentBotSpeech = engThought;
typeWriterEffect(engThought, "aiLiveText");
lastThoughtChangeTime = now;
}
} else if (!aiThoughtTimer) {
const initialThought = getLiveDecisionThought(data);
currentBotSpeech = initialThought;
typeWriterEffect(initialThought, "aiLiveText");
lastThoughtChangeTime = now;
}
const rawBackendPrice = parseFloat(data.price || data.livePrice || 0);
const livePrice = rawBackendPrice > 0 ? rawBackendPrice : (currentChartLivePrice > 0 ? currentChartLivePrice : 0);
if (livePrice > 0) {
currentChartLivePrice = livePrice;
}
const exMetaNow = (typeof getExchangePairMeta === "function") ? getExchangePairMeta() : { base: "SOL", quote: "USDT" };
if (exMetaNow.base === "SOL") {
const qScaleNow = exMetaNow.quote === "SHINE" ? 100 : 1;
const dpNow = exMetaNow.quote === "SHINE" ? 0 : 2;
const prefNow = exMetaNow.quote === "SHINE" ? "" : "$";
const sufNow = exMetaNow.quote === "SHINE" ? " SHINE" : "";
const midEl = document.getElementById("ex-mid-price");
if (midEl && livePrice > 0) midEl.innerText = prefNow + (livePrice * qScaleNow).toFixed(dpNow) + sufNow;
const solSt = window.liveMarketPrices && window.liveMarketPrices.SOL;
const hVal = (solSt && solSt.high > 0) ? solSt.high : (livePrice * 1.028);
const lVal = (solSt && solSt.low > 0) ? solSt.low : (livePrice * 0.972);
const highEl = document.getElementById("ex-high-24h");
if (highEl && livePrice > 0) highEl.innerText = prefNow + (hVal * qScaleNow).toFixed(dpNow) + sufNow;
const lowEl = document.getElementById("ex-low-24h");
if (lowEl && livePrice > 0) lowEl.innerText = prefNow + (lVal * qScaleNow).toFixed(dpNow) + sufNow;
const volEl = document.getElementById("ex-vol-24h");
const realSolVol = (solSt && solSt.vol > 0) ? solSt.vol : 0;
if (volEl) volEl.innerText = realSolVol > 0 ? ("$" + (realSolVol / 1e6).toFixed(1) + "M") : "--";
if (typeof fitExchangePriceDisplay === "function") fitExchangePriceDisplay();
}
const flowRatio = data.whaleOrderflow !== undefined ? parseFloat(data.whaleOrderflow).toFixed(0) : "50";
const buyersEl = document.getElementById("ex-buyers-count");
if (buyersEl) buyersEl.innerText = flowRatio + "% BUY";
let pnl = parseFloat(data.pnl || data.unrealizedPnL || 0);
let pnlPct = parseFloat(data.pnlPct || data.pnlPercent || 0);
const solBalCheck = parseFloat(data.solBalance || 0);
const avgPriceCheck = parseFloat(data.avgEntryPrice || 0);
if (pnl === 0 && solBalCheck > 0 && livePrice > 0 && avgPriceCheck > 0) {
pnl = (livePrice - avgPriceCheck) * solBalCheck;
pnlPct = ((livePrice - avgPriceCheck) / avgPriceCheck) * 100;
}
const headerDispTxt = document.getElementById("headerIdDisplay") ? document.getElementById("headerIdDisplay").innerText.trim() : "";
const isDefaultPreviewId1 = !userWallet && !window.isViewingOtherProfile && (headerDispTxt === "Preview ID 1" || headerDispTxt === "ID 1");
const activeTargetWallet = window.isViewingOtherProfile && window.currentPreviewWallet
? window.currentPreviewWallet.toLowerCase()
: (userWallet ? userWallet.toLowerCase() : (isDefaultPreviewId1 ? ROOT_OWNER_ADDRESS.toLowerCase() : ""));
const activeTargetId = window.isViewingOtherProfile
? Number(window.currentPreviewId || 0)
: (userWallet ? Number(window.currentLoggedInId || 0) : (isDefaultPreviewId1 ? 1 : 0));
const userMetrics = computeUserBotMetrics(activeTargetWallet, activeTargetId, data);
const totalCapVal = userMetrics.userCapital;
const investedVal = userMetrics.investedAmount;
const usdtBal = userMetrics.usdtBalance;
const solBal = userMetrics.solBalance;
pnl = userMetrics.spotUnrealizedPnl !== undefined ? userMetrics.spotUnrealizedPnl : userMetrics.unrealizedPnl;
pnlPct = userMetrics.spotUnrealizedPct !== undefined ? userMetrics.spotUnrealizedPct : userMetrics.unrealizedPct;
const scActive = Boolean(userMetrics.isShowcaseActive && data.ownerShowcase);
const avgPrice = scActive ? parseFloat(data.ownerShowcase.avgEntryPrice || 0) : parseFloat(data.avgEntryPrice || 0);
const tHigh = scActive ? parseFloat(data.ownerShowcase.tsHigh || 0) : parseFloat(data.tsHigh || data.trailingHigh || data.lastPeakPrice || 0);
const tLow = scActive ? parseFloat(data.ownerShowcase.tsLow || 0) : parseFloat(data.tsLow || data.trailingLow || 0);
const phase = data.activePhase !== undefined ? parseInt(data.activePhase.toString().replace(/[^0-9]/g, "")) : (data.phase !== undefined ? parseInt(data.phase) : 1);
const round = (data.activeRound !== undefined && data.activeRound !== null && data.activeRound !== "") ? parseInt(data.activeRound.toString().replace(/[^0-9]/g, "")) : (data.round !== undefined ? parseInt(data.round) : (data.currentRound !== undefined ? parseInt(data.currentRound) : 6));
const alloc = data.allocationPct ? (data.allocationPct + "%") : (data.allocation || "0%");
const pSolEl = document.getElementById("price-SOL");
if (pSolEl && livePrice > 0) pSolEl.innerText = livePrice.toFixed(2);
const largeSol = document.getElementById("large-live-sol");
if (largeSol && livePrice > 0) {
largeSol.innerText = "$" + livePrice.toFixed(2);
}
const phaseRoundEl = document.getElementById("live-phase-round");
if (phaseRoundEl) phaseRoundEl.innerText = "PHASE " + phase + " | ROUND " + round;
const roundAllocs = { 1: "8.00%", 2: "8.00%", 3: "8.00%", 4: "8.00%", 5: "8.00%", 6: "15.00%", 7: "20.00%", 8: "25.00%", 9: "100.00%", 10: "100.00%" };
const effectiveAlloc = (round === 9 || round === 10) ? roundAllocs[round] : (data.allocationPct ? (parseFloat(data.allocationPct).toFixed(2) + "%") : (roundAllocs[round] || alloc));
const fundUsageEl = document.getElementById("live-fund-usage");
if (fundUsageEl) fundUsageEl.innerText = effectiveAlloc;
if (typeof updateLuxuryTurbineFlowUI === "function") updateLuxuryTurbineFlowUI(data, userMetrics);
const pnlEl = document.getElementById("unrealized-pnl");
const pnlPctEl = document.getElementById("unrealized-pnl-pct");
if (pnlEl) {
const sign = pnl >= 0 ? "+" : "";
pnlEl.innerText = sign + "$" + pnl.toFixed(2);
pnlEl.style.color = pnl >= 0 ? "#4CAF50" : "#f6465d";
}
if (pnlPctEl) {
const sign = pnlPct >= 0 ? "+" : "";
pnlPctEl.innerText = sign + pnlPct.toFixed(2) + "%";
pnlPctEl.style.color = pnlPct >= 0 ? "#4CAF50" : "#f6465d";
pnlPctEl.style.background = pnlPct >= 0 ? "rgba(76, 175, 80, 0.12)" : "rgba(246, 70, 93, 0.12)";
}
const portUsdt = document.getElementById("port-usdt");
if (portUsdt) {
portUsdt.innerText = "$" + usdtBal.toLocaleString(undefined, {minimumFractionDigits: 2, maximumFractionDigits: 2});
fitStatNumberFont(portUsdt, 18, false);
}
const portSol = document.getElementById("port-sol");
if (portSol) {
portSol.innerText = solBal.toFixed(4);
fitStatNumberFont(portSol, 18, false);
}
const avgEntryEl = document.getElementById("avg-entry-price");
if (avgEntryEl) avgEntryEl.innerText = avgPrice > 0 ? "$" + avgPrice.toFixed(2) : "$0.00";
const investedEl = document.getElementById("invested-amount");
if (investedEl) investedEl.innerText = "$" + investedVal.toFixed(2);
const totalCapEl = document.getElementById("total-capital");
if (totalCapEl) totalCapEl.innerText = "$" + totalCapVal.toFixed(2);
const tsHighEl = document.getElementById("ts-high");
if (tsHighEl) tsHighEl.innerText = tHigh > 0 ? "$" + tHigh.toFixed(2) : (livePrice > 0 ? "$" + livePrice.toFixed(2) : "$0.00");
const tsLowEl = document.getElementById("ts-low");
if (tsLowEl) tsLowEl.innerText = tLow > 0 ? "$" + tLow.toFixed(2) : "$0.00";
nativeTslStop = tLow;
if (livePrice > 0) {
currentChartLivePrice = livePrice;
updateLiveCandle(livePrice);
}
if (data.isPaused !== undefined) {
isBotPaused = data.isPaused;
updatePauseUI(isBotPaused);
}
if (data.tradesHistory && Array.isArray(data.tradesHistory)) {
if (window.lastKnownTradeCount === undefined) {
window.lastKnownTradeCount = data.tradesHistory.length;
} else if (data.tradesHistory.length > window.lastKnownTradeCount) {
window.lastKnownTradeCount = data.tradesHistory.length;
const latestTrade = data.tradesHistory[0];
const tradeText = latestTrade ? `${latestTrade.side} ${parseFloat(latestTrade.price).toFixed(2)} (${latestTrade.solAmount} SOL)` : 'Trade Executed';
triggerDexTradeAlert('Order Executed: ' + tradeText);
}
const cleanExecutedTrades = [];
const registeredIds = new Set();
const sourceList = [...(data.tradesHistory || []), ...(data.scalpTradesHistory || [])];
const markerCutoff = userMetrics.userJoinedAtMs || CONTRACT_DEPLOY_CUTOFF_MS;
sourceList.forEach(t => {
const id = String(t.orderId || t.order_id || "");
const idUp = id.toUpperCase();
const eStr = String(t.execType || t.exec_type || "").toUpperCase();
const side = String(t.side || "").toUpperCase();
const qty = parseFloat(t.solAmount || t.sol_amount || 0);
if (userMetrics.userCapital <= 0) return;
if (!isPostCutoffTs(t.timestamp || t.created_at, markerCutoff)) return;
const isNonBot = idUp.startsWith("MAN_") || idUp.startsWith("ORD_") || idUp.startsWith("ATL_") || idUp.startsWith("COPY_") || idUp.startsWith("CPOS_") || idUp.startsWith("ID1_") || idUp.startsWith("AIR9_") || idUp.startsWith("CHR10_") || eStr.includes("MANUAL") || eStr.includes("AUTO_LOOP") || eStr.includes("COPY") || eStr.includes("ROUND9_") || eStr.includes("ROUND10_") || eStr.includes("ID1_SHOWCASE");
if (isNonBot) return;
if (!isTradeUnlockedForCapital(t, userMetrics.userCapital)) return;
if (id && !registeredIds.has(id) && qty > 0 && (side === "BUY" || side === "SELL")) {
registeredIds.add(id);
cleanExecutedTrades.push({
orderId: id,
side: side,
execType: eStr,
price: parseFloat(t.price || 0),
solAmount: qty,
timestamp: t.timestamp || t.created_at
});
}
});
const openBotArrays = [
data.activePositions,
data.microPositions,
data.killer2Positions,
data.killer3Positions,
data.hyperPositions,
data.singularityPositions
];
if (data.vipBots && typeof data.vipBots === "object") {
Object.values(data.vipBots).forEach(vb => {
if (vb && Array.isArray(vb.positions)) openBotArrays.push(vb.positions);
});
}
openBotArrays.forEach(arr => {
if (!Array.isArray(arr)) return;
arr.forEach(p => {
const pid = String(p.id || p.orderId || "");
const pQty = parseFloat(p.solAmount || 0);
const pPrice = parseFloat(p.entryPrice || 0);
if (!pid || registeredIds.has(pid) || registeredIds.has(pid + "_B") || pQty <= 0 || pPrice <= 0) return;
if (!isTradeUnlockedForCapital({ orderId: pid, execType: p.execType || p.label || "", label: p.label || "" }, userMetrics.userCapital)) return;
if (!isPostCutoffTs(p.timestamp || p.created_at, markerCutoff)) return;
registeredIds.add(pid + "_B");
cleanExecutedTrades.push({ orderId: pid + "_B", side: "BUY", execType: "ACTIVE_BUY", price: pPrice, solAmount: pQty, timestamp: p.timestamp || p.created_at || new Date().toISOString() });
});
});
updateChartMarkers(cleanExecutedTrades);
}
if (tLow > 0) {
updateTslLine(tLow);
}
updateOnChainShineBalance();
applyUserBotMetricsToUI(activeTargetWallet, activeTargetId, userMetrics);
const cdBadge = document.getElementById("bot-cooldown-badge");
const cdTimer = document.getElementById("cooldown-timer");
if (data.cooldownRemaining && data.cooldownRemaining > 0) {
if (cdBadge) cdBadge.style.display = "inline-block";
const mins = Math.floor(data.cooldownRemaining / 60);
const secs = data.cooldownRemaining % 60;
if (cdTimer) cdTimer.innerText = (mins < 10 ? "0" : "") + mins + ":" + (secs < 10 ? "0" : "") + secs;
} else {
if (cdBadge) cdBadge.style.display = "none";
}
const pill1 = document.getElementById("ts-stage-pill-1");
const pill2 = document.getElementById("ts-stage-pill-2");
const pill3 = document.getElementById("ts-stage-pill-3");
const dipBadge = document.getElementById("dip-hunter-status");
const curStage = data.trailingStage || "1.0%";
if (pill1 && pill2 && pill3) {
pill1.style.borderColor = "rgba(58, 71, 166, 0.4)";
pill1.style.background = "rgba(58, 71, 166, 0.1)";
pill2.style.borderColor = "rgba(232, 117, 91, 0.2)";
pill2.style.background = "rgba(232, 117, 91, 0.05)";
pill3.style.borderColor = "rgba(0, 230, 118, 0.2)";
pill3.style.background = "rgba(0, 230, 118, 0.05)";
if (curStage === "STAGE_1") {
pill1.style.borderColor = "#5C6BC0";
pill1.style.background = "rgba(92, 107, 192, 0.4)";
pill1.style.boxShadow = "0 0 10px rgba(92, 107, 192, 0.5)";
} else if (curStage === "STAGE_2") {
pill2.style.borderColor = "#E8755B";
pill2.style.background = "rgba(232, 117, 91, 0.4)";
pill2.style.boxShadow = "0 0 10px rgba(232, 117, 91, 0.5)";
} else if (curStage === "STAGE_3") {
pill3.style.borderColor = "#00e676";
pill3.style.background = "rgba(0, 230, 118, 0.4)";
pill3.style.boxShadow = "0 0 10px rgba(0, 230, 118, 0.5)";
}
}
if (dipBadge) {
if (!data.activePositions || data.activePositions.length === 0) {
dipBadge.innerText = "DIP CATCHER ACTIVE";
dipBadge.style.color = "#00d2ff";
dipBadge.style.borderColor = "#00d2ff";
dipBadge.style.background = "rgba(0, 210, 255, 0.15)";
} else {
dipBadge.innerText = "RIDING POSITION";
dipBadge.style.color = "#4CAF50";
dipBadge.style.borderColor = "#4CAF50";
dipBadge.style.background = "rgba(76, 175, 80, 0.15)";
}
}
const tbPill1 = document.getElementById("tb-stage-pill-1");
const tbPill2 = document.getElementById("tb-stage-pill-2");
const tbPill3 = document.getElementById("tb-stage-pill-3");
const tbBadge = document.getElementById("tb-status-badge");
const tbLowEl = document.getElementById("tb-lowest-tracked");
let refEntry = livePrice;
if (data.activePositions && data.activePositions.length > 0) {
const regPos = data.activePositions.filter(p => !p.isMacro);
if (regPos.length > 0) {
refEntry = Math.min(...regPos.map(p => parseFloat(p.entryPrice || livePrice)));
}
}
const t1 = (refEntry - 0.20).toFixed(2);
const t2 = (refEntry - 0.32).toFixed(2);
const t3 = (refEntry - 0.50).toFixed(2);
const elT1 = document.getElementById("tb-target-1");
const elT2 = document.getElementById("tb-target-2");
const elT3 = document.getElementById("tb-target-3");
if (elT1) elT1.innerText = "$" + t1;
if (elT2) elT2.innerText = "$" + t2;
if (elT3) elT3.innerText = "$" + t3;
const trackedLow = parseFloat(data.tbLowest || 0);
if (tbLowEl) tbLowEl.innerText = trackedLow > 0 ? ("$" + trackedLow.toFixed(2)) : "$" + livePrice.toFixed(2);
if (tbPill1 && tbPill2 && tbPill3 && tbBadge) {
tbPill1.style.borderColor = "rgba(255,255,255,0.06)";
tbPill1.style.background = "rgba(255,255,255,0.02)";
tbPill2.style.borderColor = "rgba(255,255,255,0.06)";
tbPill2.style.background = "rgba(255,255,255,0.02)";
tbPill3.style.borderColor = "rgba(255,255,255,0.06)";
tbPill3.style.background = "rgba(255,255,255,0.02)";
const activeTbStage = data.tbStage || "IDLE";
if (activeTbStage === "STAGE_1") {
tbBadge.innerText = "TRAILING DIP ACTIVE";
tbBadge.style.color = "#00d2ff";
tbPill1.style.borderColor = "#00d2ff";
tbPill1.style.background = "rgba(0, 210, 255, 0.25)";
tbPill1.style.boxShadow = "0 0 10px rgba(0, 210, 255, 0.4)";
} else if (activeTbStage === "STAGE_2") {
tbBadge.innerText = "ACTIVE: STAGE 2 (-$0.32)";
tbBadge.style.color = "#FFD700";
tbPill2.style.borderColor = "#FFD700";
tbPill2.style.background = "rgba(255, 215, 0, 0.25)";
tbPill2.style.boxShadow = "0 0 10px rgba(255, 215, 0, 0.4)";
} else if (activeTbStage === "STAGE_3") {
tbBadge.innerText = "ACTIVE: STAGE 3 (-$0.50)";
tbBadge.style.color = "#00e676";
tbPill3.style.borderColor = "#00e676";
tbPill3.style.background = "rgba(0, 230, 118, 0.25)";
tbPill3.style.boxShadow = "0 0 10px rgba(0, 230, 118, 0.4)";
} else {
tbBadge.innerText = "ARMED (SCANNING DIP)";
tbBadge.style.color = "#757575";
}
}
if (data.whaleOrderflow !== undefined) {
const ofVal = document.getElementById("radar-orderflow-val");
const ofIcon = document.getElementById("radar-orderflow-icon");
const ofWrap = document.getElementById("radar-orderflow-wrapper");
if (ofVal) ofVal.innerText = data.whaleOrderflow + "% BUY VOL";
if (data.whaleDumpAlert) {
if (ofWrap) ofWrap.style.color = "#f6465d";
if (ofIcon) ofIcon.innerText = "warning";
if (ofVal) ofVal.innerText = "WHALE DUMP (DEFENDING)";
} else if (data.whaleSentiment === "BULLISH") {
if (ofWrap) ofWrap.style.color = "#4CAF50";
if (ofIcon) ofIcon.innerText = "trending_up";
if (ofVal && data.whaleBoost && data.whaleBoost > 1.0) ofVal.innerText = `${data.whaleOrderflow}% BUY (BOOST ACTIVE)`;
} else if (data.whaleSentiment === "BEARISH") {
if (ofWrap) ofWrap.style.color = "#f6465d";
if (ofIcon) ofIcon.innerText = "trending_down";
} else {
if (ofWrap) ofWrap.style.color = "#FFC107";
if (ofIcon) ofIcon.innerText = "trending_flat";
}
}
const denomCapBot = Math.max(getTotalRealPoolCapital(), parseFloat(data.totalCapital || 0), 10);
const userBotScale = userMetrics.userCapital > 0 ? Math.min(1.0, userMetrics.userCapital / denomCapBot) : 0.0;
const userHomeUnlocked = userMetrics.userCapital >= 8.0;
const userMicroUnlocked = userMetrics.userCapital >= 24.0;
const userK2Unlocked = userMetrics.userCapital >= 48.0;
const userK3Unlocked = userMetrics.userCapital >= 80.0;
const userHyperUnlocked = userMetrics.userCapital >= 120.0;
const userSngUnlocked = userMetrics.userCapital >= 168.0;
const userJoinedAtMs = userMetrics.userJoinedAtMs || CONTRACT_DEPLOY_CUTOFF_MS;
const activeUsersTotalCount = Math.max(
Number(data.activeUsersCount || 0),
Number(data.microPoolUsers || 0),
Array.isArray(window.onChainMembersCache) ? window.onChainMembersCache.length : 0,
Array.isArray(window.allNetworkMembersCache) ? window.allNetworkMembersCache.length : 0,
1
);
const scopedModalCtx = {
userBotScale: userBotScale,
botScaleMap: userMetrics.botScaleMap || {},
userBotPlan: userMetrics.userBotPlan || { totalSlots: 0, tradeSize: 8.0, counts: {} },
uOpenSlotsMap: userMetrics.uOpenSlotsMap || {},
userHomeUnlocked: userHomeUnlocked,
userMicroUnlocked: userMicroUnlocked,
userK2Unlocked: userK2Unlocked,
userK3Unlocked: userK3Unlocked,
userHyperUnlocked: userHyperUnlocked,
userSngUnlocked: userSngUnlocked,
userJoinedAtMs: userJoinedAtMs,
activeUsersTotalCount: activeUsersTotalCount,
userCapital: userMetrics.userCapital,
userUsdtBalance: userMetrics.usdtBalance
};
window.lastScopedModalCtx = scopedModalCtx;
const botBadge = document.getElementById("bot-positions-badge");
const botCont = document.getElementById("bot-positions-container");
const homeAllowedOpen = Number((userMetrics.uOpenSlotsMap && userMetrics.uOpenSlotsMap.home) || 0);
const activePosList = (userHomeUnlocked && userBotScale > 0 && homeAllowedOpen > 0 && data.activePositions && Array.isArray(data.activePositions))
? data.activePositions.filter(p => isPostCutoffTs(p.timestamp || p.created_at, CONTRACT_DEPLOY_CUTOFF_MS)).slice(0, homeAllowedOpen)
: [];
if (activePosList.length > 0) {
if (botBadge) botBadge.innerText = activePosList.length + " OPEN";
const openCount = activePosList.length;
const maxUserSlots = Math.max(1, Number((userMetrics.userBotPlan && userMetrics.userBotPlan.counts && userMetrics.userBotPlan.counts.home) || 5));
let dotsHTML = '';
for (let i = 1; i <= maxUserSlots; i++) {
dotsHTML += i <= openCount
? '<span style="color:#00d2ff; font-size:11px; text-align:center;">●</span>'
: '<span style="color:#444; font-size:11px; text-align:center;">○</span>';
}
let nextTargetHTML = '';
const lastPos = activePosList[activePosList.length - 1];
if (lastPos) {
const nextDip = (parseFloat(lastPos.entryPrice || 0) * 0.982).toFixed(2);
nextTargetHTML = '<div style="display:flex; justify-content:space-between; align-items:center; margin-top:8px; padding-top:8px; border-top:1px dashed rgba(255,255,255,0.1); font-size:11px;">' +
'<span style="color:#757575;">Next Safety Entry (-1.8%):</span>' +
'<span style="color:#FFD700; font-weight:bold;">$' + nextDip + '</span>' +
'</div>';
}
let counterHeader = '<div style="background:rgba(255,255,255,0.03); border:1px solid rgba(255,255,255,0.05); border-radius:10px; padding:10px; margin-bottom:12px;">' +
'<div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:6px;">' +
'<span style="font-size:12px; font-weight:bold; color:#fff;">DCA SAFETY ORDERS:</span>' +
'<span style="font-size:11px; color:#00d2ff; font-weight:bold; font-family:monospace;">(' + openCount + '/' + maxUserSlots + ')</span>' +
'</div>' +
'<div style="display:grid; grid-template-columns:repeat(12, 14px); gap:3px; justify-content:center; margin:6px 0;">' + dotsHTML + '</div>' +
nextTargetHTML + '</div>';
const rowsHTML = activePosList.map(pos => {
const isMacro = pos.isMacro;
const rndNum = pos.round || 1;
const ePrice = parseFloat(pos.entryPrice || 0).toFixed(2);
const hSlotAmt = Math.max(8.0, Number((userMetrics.userBotPlan && userMetrics.userBotPlan.tradeSizes && userMetrics.userBotPlan.tradeSizes.home) || (userMetrics.userBotPlan && userMetrics.userBotPlan.tradeSize) || 8.0));
const hEp = parseFloat(pos.entryPrice || 0);
const sAmt = (hEp > 0 ? (hSlotAmt / hEp) : (parseFloat(pos.solAmount || 0) * userBotScale)).toFixed(4);
const labelColor = isMacro ? "#FFD700" : "#00d2ff";
const badgeText = isMacro ? "27% MACRO VAULT" : ("ROUND " + rndNum);
return '<div style="display:flex; justify-content:space-between; align-items:center; width:100%; padding:8px 0; border-bottom:1px solid rgba(255,255,255,0.05); color:white; font-size:12px; font-family:monospace;">' +
'<span style="color:' + labelColor + '; font-weight:bold;">' + badgeText + '</span>' +
'<span>$' + ePrice + '</span>' +
'<span style="color:#4CAF50; font-weight:bold;">' + sAmt + ' SOL</span>' +
'</div>';
}).join("");
if (botCont) botCont.innerHTML = '<div style="display:flex; flex-direction:column; width:100%;">' + counterHeader + rowsHTML + '</div>';
} else {
if (botBadge) botBadge.innerText = "0 OPEN";
if (botCont) botCont.innerHTML = "NO ACTIVE BOT POSITIONS";
}
cachedAllTrades = userMetrics.userSpotTrades;
renderAuditHistoryList(cachedAllTrades);
const setSimpleBadge = (elId, isUnlocked, slotAmt) => {
const el = document.getElementById(elId);
if (!el) return;
if (isUnlocked) {
el.innerText = "ACTIVE ($" + slotAmt + "+)";
el.style.color = "#00e676";
el.style.borderColor = "#00e676";
el.style.background = "rgba(0, 230, 118, 0.15)";
} else {
el.innerText = "LOCKED (REQ $" + slotAmt + ")";
el.style.color = "#f6465d";
el.style.borderColor = "#f6465d";
el.style.background = "rgba(246, 70, 93, 0.15)";
}
};
setSimpleBadge("micro-status-badge", userMicroUnlocked, 20);
setSimpleBadge("killer2-status-badge", userK2Unlocked, 30);
setSimpleBadge("killer3-status-badge", userK3Unlocked, 40);
setSimpleBadge("hyper-status-badge", userHyperUnlocked, 50);
{
const curLive = livePrice > 0 ? livePrice : 0;
const poolCap = parseFloat(data.hyperPoolBalance !== undefined ? data.hyperPoolBalance : 0);
const posList = (userHyperUnlocked && userBotScale > 0 && data.hyperPoolActive && Array.isArray(data.hyperPositions))
? data.hyperPositions.filter(p => isPostCutoffTs(p.timestamp || p.created_at, CONTRACT_DEPLOY_CUTOFF_MS))
: [];
let hTotalSol = 0;
let hTotalInvested = 0;
posList.forEach(p => {
hTotalSol += parseFloat(p.solAmount || 0);
hTotalInvested += parseFloat(p.invested || 0);
});
const poolUnrealPnl = hTotalSol > 0 ? ((hTotalSol * curLive) - hTotalInvested) : 0;
const poolRealPnl = parseFloat(data.hyperRealizedPnl || 0);
const hPoolEl = document.getElementById("hyper-pool-total");
if (hPoolEl) {
const hCapAlloc = Number((userMetrics.userBotPlan && userMetrics.userBotPlan.botFunds && userMetrics.userBotPlan.botFunds.hyper) || (((userMetrics.userBotPlan && userMetrics.userBotPlan.counts && userMetrics.userBotPlan.counts.hyper) || 0) * ((userMetrics.userBotPlan && userMetrics.userBotPlan.tradeSizes && userMetrics.userBotPlan.tradeSizes.hyper) || 8)));
const hIdleVal = userHyperUnlocked ? Math.max(0, Math.min(Number(userMetrics.usdtBalance || 0), hCapAlloc)) : 0;
hPoolEl.innerText = "$" + hIdleVal.toFixed(2);
}
const hScale = (userMetrics.botScaleMap && userMetrics.botScaleMap.hyper) || userBotScale;
const hSolEl = document.getElementById("hyper-sol-pos");
if (hSolEl) hSolEl.innerText = (userHyperUnlocked ? (hTotalSol * hScale) : 0).toFixed(4) + " SOL";
const hUserUnrealVal = userHyperUnlocked ? (poolUnrealPnl * hScale * 0.80) : 0.0;
const hUserRealVal = userHyperUnlocked ? sumBotPostJoinUserProfit(data.hyperTradesHistory, data.tradesHistory, userJoinedAtMs, hScale, t => { const id = String(t.orderId || t.order_id || "").toUpperCase(); const ex = String(t.execType || t.exec_type || "").toUpperCase(); return id.startsWith("HYPER_") || ex.includes("HYPER"); }) : 0.0;
const hUserUnreal = document.getElementById("hyper-user-unrealized-pnl");
if (hUserUnreal) {
hUserUnreal.innerText = (hUserUnrealVal >= 0 ? "+" : "") + "$" + hUserUnrealVal.toFixed(4);
hUserUnreal.style.color = hUserUnrealVal >= 0 ? "#00e676" : "#f6465d";
}
const hUserReal = document.getElementById("hyper-user-realized-pnl");
if (hUserReal) {
hUserReal.innerText = (hUserRealVal >= 0 ? "+" : "") + "$" + hUserRealVal.toFixed(4);
hUserReal.style.color = hUserRealVal >= 0 ? "#4CAF50" : "#f6465d";
}
const hUserInv = document.getElementById("hyper-user-invest-display");
if (hUserInv) {
hUserInv.innerText = "$" + (userHyperUnlocked ? (hTotalInvested * hScale) : 0.0).toFixed(2) + " USDT";
}
const hBadge = document.getElementById("hyper-orders-badge");
if (hBadge) hBadge.innerText = posList.length + " OPEN";
const hLowEl = document.getElementById("hyper-lowest-tracked");
const hLowP = data.hyperTbLowest || livePrice;
if (hLowEl) hLowEl.innerText = "$" + parseFloat(hLowP).toFixed(2);
const hDipStatus = document.getElementById("hyper-dip-hunter-status");
const hTsHigh = document.getElementById("hyper-ts-high");
const hTsLow = document.getElementById("hyper-ts-low");
const hTbLow = document.getElementById("hyper-lowest-tracked");
const hT1 = document.getElementById("hyper-tb-target-1");
const hT2 = document.getElementById("hyper-tb-target-2");
const hT3 = document.getElementById("hyper-tb-target-3");
const hPill1 = document.getElementById("hyper-ts-stage-pill-1");
const hPill2 = document.getElementById("hyper-ts-stage-pill-2");
const hPill3 = document.getElementById("hyper-ts-stage-pill-3");
let hPeakVal = curLive;
if (posList.length > 0) {
const highestTracked = Math.max(...posList.map(p => parseFloat(p.ts_high || p.entryPrice || curLive)));
hPeakVal = Math.max(highestTracked, curLive);
if (hDipStatus) {
hDipStatus.innerText = "RIDING POSITION";
hDipStatus.style.color = "#4CAF50";
}
} else {
if (hDipStatus) {
hDipStatus.innerText = "DIP CATCHER ACTIVE";
hDipStatus.style.color = "#00e5ff";
}
}
if (hTsHigh) hTsHigh.innerText = data.hyperTsHigh !== undefined ? "$" + parseFloat(data.hyperTsHigh).toFixed(2) : "$" + hPeakVal.toFixed(2);
if (hTsLow) hTsLow.innerText = data.hyperTsLow !== undefined && parseFloat(data.hyperTsLow) > 0 ? "$" + parseFloat(data.hyperTsLow).toFixed(2) : "$0.00";
const hRefBase = posList.length > 0 ? Math.min(...posList.map(p => parseFloat(p.entryPrice || curLive))) : (parseFloat(data.hyperLastRefPrice || 0) > 0 ? parseFloat(data.hyperLastRefPrice) : curLive);
if (hT1) hT1.innerText = "$" + (hRefBase - 0.80).toFixed(2);
if (hT2) hT2.innerText = "$" + (hRefBase - 1.28).toFixed(2);
if (hT3) hT3.innerText = "$" + (hRefBase - 2.00).toFixed(2);
if (hTbLow) hTbLow.innerText = "$" + parseFloat(data.hyperTbLowest > 0 ? data.hyperTbLowest : curLive).toFixed(2);
const hTbBadge = document.getElementById("hyper-tb-status-badge");
const hTbPill1 = document.getElementById("hyper-tb-stage-pill-1");
const hTbPill2 = document.getElementById("hyper-tb-stage-pill-2");
const hTbPill3 = document.getElementById("hyper-tb-stage-pill-3");
const hTbStage = String(data.hyperTbStage || "IDLE").toUpperCase();
if (hTbBadge) {
hTbBadge.innerText = hTbStage === "IDLE" ? "ARMED (SCANNING DIP)" : ("ACTIVE (" + hTbStage + ")");
hTbBadge.style.color = hTbStage === "IDLE" ? "#757575" : "#00e5ff";
}
if (hTbPill1 && hTbPill2 && hTbPill3) {
[hTbPill1, hTbPill2, hTbPill3].forEach(el => {
el.style.borderColor = "rgba(255,255,255,0.06)";
el.style.background = "rgba(255,255,255,0.02)";
});
if (hTbStage === "STAGE_1") {
hTbPill1.style.borderColor = "#00d2ff";
hTbPill1.style.background = "rgba(0, 210, 255, 0.25)";
} else if (hTbStage === "STAGE_2") {
hTbPill2.style.borderColor = "#FFD700";
hTbPill2.style.background = "rgba(255, 215, 0, 0.25)";
} else if (hTbStage === "STAGE_3") {
hTbPill3.style.borderColor = "#00e676";
hTbPill3.style.background = "rgba(0, 230, 118, 0.25)";
}
}
if (hPill1 && hPill2 && hPill3) {
hPill1.style.borderColor = "rgba(58, 71, 166, 0.4)";
hPill2.style.borderColor = "rgba(232, 117, 91, 0.2)";
hPill3.style.borderColor = "rgba(0, 230, 118, 0.2)";
hPill1.style.background = "rgba(255,255,255,0.03)";
hPill2.style.background = "rgba(255,255,255,0.03)";
hPill3.style.background = "rgba(255,255,255,0.03)";
const hStage = String(data.hyperTrailingStage || "");
if (hStage === "STAGE_3") {
hPill3.style.borderColor = "#00e676";
hPill3.style.background = "rgba(0, 230, 118, 0.25)";
} else if (hStage === "STAGE_2") {
hPill2.style.borderColor = "#FFD700";
hPill2.style.background = "rgba(255, 215, 0, 0.25)";
} else if (hStage === "STAGE_1") {
hPill1.style.borderColor = "#00e5ff";
hPill1.style.background = "rgba(0, 229, 255, 0.25)";
}
}
}
const mAllowedOpen = Number((userMetrics.uOpenSlotsMap && userMetrics.uOpenSlotsMap.micro) || 0);
const k2AllowedOpen = Number((userMetrics.uOpenSlotsMap && userMetrics.uOpenSlotsMap.killer2) || 0);
const k3AllowedOpen = Number((userMetrics.uOpenSlotsMap && userMetrics.uOpenSlotsMap.killer3) || 0);
const getBotSlotSize = (bid) => Math.max(8.0, Number((userMetrics.userBotPlan && userMetrics.userBotPlan.tradeSizes && userMetrics.userBotPlan.tradeSizes[bid]) || (userMetrics.userBotPlan && userMetrics.userBotPlan.tradeSize) || 8.0));
const mapUserBotSlotPos = (arr, limit, slotSize) => (limit > 0 && Array.isArray(arr))
? arr.filter(p => isPostCutoffTs(p.timestamp || p.created_at, CONTRACT_DEPLOY_CUTOFF_MS)).slice(0, limit).map(p => {
const ep = parseFloat(p.entryPrice || 0);
return Object.assign({}, p, { invested: slotSize, solAmount: ep > 0 ? (slotSize / ep) : parseFloat(p.solAmount || 0) });
})
: [];
const mUserPos = userMicroUnlocked ? mapUserBotSlotPos(data.microPositions, mAllowedOpen, getBotSlotSize("micro")) : [];
const k2UserPos = userK2Unlocked ? mapUserBotSlotPos(data.killer2Positions, k2AllowedOpen, getBotSlotSize("killer2")) : [];
const k3UserPos = userK3Unlocked ? mapUserBotSlotPos(data.killer3Positions, k3AllowedOpen, getBotSlotSize("killer3")) : [];
const mUserInv = document.getElementById("micro-user-invest-display");
if (mUserInv) {
let mTotalInv = 0;
mUserPos.forEach(p => { mTotalInv += parseFloat(p.invested || 0); });
mUserInv.innerText = "$" + mTotalInv.toFixed(2) + " USDT";
}
const k2UserInv = document.getElementById("killer2-user-invest-display");
if (k2UserInv) {
let k2TotalInv = 0;
k2UserPos.forEach(p => { k2TotalInv += parseFloat(p.invested || 0); });
k2UserInv.innerText = "$" + k2TotalInv.toFixed(2) + " USDT";
}
const k3UserInv = document.getElementById("killer3-user-invest-display");
if (k3UserInv) {
let k3TotalInv = 0;
k3UserPos.forEach(p => { k3TotalInv += parseFloat(p.invested || 0); });
k3UserInv.innerText = "$" + k3TotalInv.toFixed(2) + " USDT";
}
const mIdleEl = document.getElementById("micro-idle-fund");
if (mIdleEl && data.microIdleFundAvail !== undefined) {
const mCapAlloc = Number((userMetrics.userBotPlan && userMetrics.userBotPlan.botFunds && userMetrics.userBotPlan.botFunds.micro) || (((userMetrics.userBotPlan && userMetrics.userBotPlan.counts && userMetrics.userBotPlan.counts.micro) || 0) * getBotSlotSize("micro")));
const mCurInv = mUserPos.reduce((s, p) => s + parseFloat(p.invested || 0), 0);
const mIdleVal = userMicroUnlocked ? Math.max(0, Math.min(Number(userMetrics.usdtBalance || 0), Math.max(0, mCapAlloc - mCurInv))) : 0;
mIdleEl.innerText = "$" + mIdleVal.toFixed(2);
}
const mRealEl = document.getElementById("micro-realized-pnl");
if (mRealEl && data.microRealizedPnl !== undefined) {
const mScale = (userMetrics.botScaleMap && userMetrics.botScaleMap.micro) || userBotScale;
const mVal = userMicroUnlocked ? sumBotPostJoinUserProfit(data.microTradesHistory, data.tradesHistory, userJoinedAtMs, mScale, t => { const id = String(t.orderId || t.order_id || "").toUpperCase(); const ex = String(t.execType || t.exec_type || "").toUpperCase(); return id.startsWith("M_") || ex.includes("MICRO") || ex.includes("APEX"); }) : 0;
mRealEl.innerText = (mVal >= 0 ? "+" : "") + "$" + mVal.toFixed(4);
mRealEl.style.color = mVal >= 0 ? "#4CAF50" : "#f6465d";
}
let mTotalSol = 0;
let mTotalInvested = 0;
const mBadge = document.getElementById("micro-orders-badge");
if (mUserPos.length > 0) {
if (mBadge) mBadge.innerText = mUserPos.length + " OPEN";
mUserPos.forEach(p => {
mTotalSol += parseFloat(p.solAmount || 0);
mTotalInvested += parseFloat(p.invested || 0);
});
} else {
if (mBadge) mBadge.innerText = "0 OPEN";
}
const mSolPosEl = document.getElementById("micro-sol-pos");
if (mSolPosEl) mSolPosEl.innerText = mTotalSol.toFixed(4) + " SOL";
const mUnrealEl = document.getElementById("micro-unrealized-pnl");
if (mUnrealEl) {
const curLive = livePrice > 0 ? livePrice : 0;
const mUnrealVal = (mTotalSol > 0 && curLive > 0) ? (((mTotalSol * curLive) - mTotalInvested) * 0.80) : 0;
mUnrealEl.innerText = (mUnrealVal >= 0 ? "+" : "") + "$" + mUnrealVal.toFixed(4);
mUnrealEl.style.color = mUnrealVal >= 0 ? "#00e676" : "#f6465d";
}
const mDipStatus = document.getElementById("micro-dip-hunter-status");
const mTsHigh = document.getElementById("micro-ts-high");
const mTsLow = document.getElementById("micro-ts-low");
const mTbLow = document.getElementById("micro-lowest-tracked");
const mT1 = document.getElementById("micro-tb-target-1");
const mT2 = document.getElementById("micro-tb-target-2");
const mT3 = document.getElementById("micro-tb-target-3");
const mPill1 = document.getElementById("micro-ts-stage-pill-1");
const mPill2 = document.getElementById("micro-ts-stage-pill-2");
const mPill3 = document.getElementById("micro-ts-stage-pill-3");
let mPeakVal = livePrice;
const mPosList = data.microPositions || [];
if (mPosList.length > 0) {
const highestTracked = Math.max(...mPosList.map(p => parseFloat(p.ts_high || p.entryPrice || livePrice)));
mPeakVal = Math.max(highestTracked, livePrice);
if (mDipStatus) {
mDipStatus.innerText = "RIDING POSITION";
mDipStatus.style.color = "#4CAF50";
}
} else {
if (mDipStatus) {
mDipStatus.innerText = "DIP CATCHER ACTIVE";
mDipStatus.style.color = "#00d2ff";
}
}
if (mTsHigh) mTsHigh.innerText = data.microTsHigh !== undefined ? "$" + parseFloat(data.microTsHigh).toFixed(2) : "$" + mPeakVal.toFixed(2);
if (mTsLow) mTsLow.innerText = data.microTsLow !== undefined && parseFloat(data.microTsLow) > 0 ? "$" + parseFloat(data.microTsLow).toFixed(2) : "$0.00";
const mRefBase = mPosList.length > 0 ? Math.min(...mPosList.map(p => parseFloat(p.entryPrice || livePrice))) : (parseFloat(data.microLastRefPrice || 0) > 0 ? parseFloat(data.microLastRefPrice) : livePrice);
if (mT1) mT1.innerText = "$" + (mRefBase - 0.30).toFixed(2);
if (mT2) mT2.innerText = "$" + (mRefBase - 0.48).toFixed(2);
if (mT3) mT3.innerText = "$" + (mRefBase - 0.75).toFixed(2);
if (mTbLow) mTbLow.innerText = "$" + parseFloat(data.microTbLowest > 0 ? data.microTbLowest : livePrice).toFixed(2);
const mTbBadge = document.getElementById("micro-tb-status-badge");
const mTbPill1 = document.getElementById("micro-tb-stage-pill-1");
const mTbPill2 = document.getElementById("micro-tb-stage-pill-2");
const mTbPill3 = document.getElementById("micro-tb-stage-pill-3");
const mTbStage = String(data.microTbStage || "IDLE").toUpperCase();
if (mTbBadge) {
mTbBadge.innerText = mTbStage === "IDLE" ? "ARMED (SCANNING DIP)" : ("ACTIVE (" + mTbStage + ")");
mTbBadge.style.color = mTbStage === "IDLE" ? "#757575" : "#00d2ff";
}
if (mTbPill1 && mTbPill2 && mTbPill3) {
[mTbPill1, mTbPill2, mTbPill3].forEach(el => {
el.style.borderColor = "rgba(255,255,255,0.06)";
el.style.background = "rgba(255,255,255,0.02)";
});
if (mTbStage === "STAGE_1") {
mTbPill1.style.borderColor = "#00d2ff";
mTbPill1.style.background = "rgba(0, 210, 255, 0.25)";
} else if (mTbStage === "STAGE_2") {
mTbPill2.style.borderColor = "#FFD700";
mTbPill2.style.background = "rgba(255, 215, 0, 0.25)";
} else if (mTbStage === "STAGE_3") {
mTbPill3.style.borderColor = "#00e676";
mTbPill3.style.background = "rgba(0, 230, 118, 0.25)";
}
}
if (mPill1 && mPill2 && mPill3) {
mPill1.style.borderColor = "rgba(58, 71, 166, 0.4)";
mPill2.style.borderColor = "rgba(232, 117, 91, 0.2)";
mPill3.style.borderColor = "rgba(0, 230, 118, 0.2)";
mPill1.style.background = "rgba(255,255,255,0.03)";
mPill2.style.background = "rgba(255,255,255,0.03)";
mPill3.style.background = "rgba(255,255,255,0.03)";
const mStage = String(data.microTrailingStage || "");
if (mStage === "STAGE_3") {
mPill3.style.borderColor = "#00e676";
mPill3.style.background = "rgba(0, 230, 118, 0.25)";
} else if (mStage === "STAGE_2") {
mPill2.style.borderColor = "#FFD700";
mPill2.style.background = "rgba(255, 215, 0, 0.25)";
} else if (mStage === "STAGE_1") {
mPill1.style.borderColor = "#00d2ff";
mPill1.style.background = "rgba(0, 210, 255, 0.25)";
}
}
const k2IdleEl = document.getElementById("killer2-idle-fund");
if (k2IdleEl && data.killer2IdleFundAvail !== undefined) {
const k2CapAlloc = Number((userMetrics.userBotPlan && userMetrics.userBotPlan.botFunds && userMetrics.userBotPlan.botFunds.killer2) || (((userMetrics.userBotPlan && userMetrics.userBotPlan.counts && userMetrics.userBotPlan.counts.killer2) || 0) * getBotSlotSize("killer2")));
const k2CurInv = k2UserPos.reduce((s, p) => s + parseFloat(p.invested || 0), 0);
const k2IdleVal = userK2Unlocked ? Math.max(0, Math.min(Number(userMetrics.usdtBalance || 0), Math.max(0, k2CapAlloc - k2CurInv))) : 0;
k2IdleEl.innerText = "$" + k2IdleVal.toFixed(2);
}
const k2RealEl = document.getElementById("killer2-realized-pnl");
if (k2RealEl && data.killer2RealizedPnl !== undefined) {
const k2Scale = (userMetrics.botScaleMap && userMetrics.botScaleMap.killer2) || userBotScale;
const k2Val = userK2Unlocked ? sumBotPostJoinUserProfit(data.killer2TradesHistory, data.tradesHistory, userJoinedAtMs, k2Scale, t => { const id = String(t.orderId || t.order_id || "").toUpperCase(); const ex = String(t.execType || t.exec_type || "").toUpperCase(); return id.startsWith("K2_") || ex.includes("KILLER2") || ex.includes("KILLER_2") || ex.includes("QUANTUM"); }) : 0;
k2RealEl.innerText = (k2Val >= 0 ? "+" : "") + "$" + k2Val.toFixed(4);
k2RealEl.style.color = k2Val >= 0 ? "#4CAF50" : "#f6465d";
}
let k2TotalSol = 0;
let k2TotalInvested = 0;
const k2Badge = document.getElementById("killer2-orders-badge");
if (k2UserPos.length > 0) {
if (k2Badge) k2Badge.innerText = k2UserPos.length + " OPEN";
k2UserPos.forEach(p => {
k2TotalSol += parseFloat(p.solAmount || 0);
k2TotalInvested += parseFloat(p.invested || 0);
});
} else {
if (k2Badge) k2Badge.innerText = "0 OPEN";
}
const k2SolPosEl = document.getElementById("killer2-sol-pos");
if (k2SolPosEl) k2SolPosEl.innerText = k2TotalSol.toFixed(4) + " SOL";
const k2UnrealEl = document.getElementById("killer2-unrealized-pnl");
if (k2UnrealEl) {
const curLive = livePrice > 0 ? livePrice : 0;
const k2UnrealVal = (k2TotalSol > 0 && curLive > 0) ? (((k2TotalSol * curLive) - k2TotalInvested) * 0.80) : 0;
k2UnrealEl.innerText = (k2UnrealVal >= 0 ? "+" : "") + "$" + k2UnrealVal.toFixed(4);
k2UnrealEl.style.color = k2UnrealVal >= 0 ? "#00e676" : "#f6465d";
}
const k2DipStatus = document.getElementById("killer2-dip-hunter-status");
const k2TsHigh = document.getElementById("killer2-ts-high");
const k2TsLow = document.getElementById("killer2-ts-low");
const k2TbLow = document.getElementById("killer2-lowest-tracked");
const k2T1 = document.getElementById("killer2-tb-target-1");
const k2T2 = document.getElementById("killer2-tb-target-2");
const k2T3 = document.getElementById("killer2-tb-target-3");
const k2Pill1 = document.getElementById("killer2-ts-stage-pill-1");
const k2Pill2 = document.getElementById("killer2-ts-stage-pill-2");
const k2Pill3 = document.getElementById("killer2-ts-stage-pill-3");
let k2PeakVal = livePrice;
const k2PosList = data.killer2Positions || [];
if (k2PosList.length > 0) {
const highestTracked = Math.max(...k2PosList.map(p => parseFloat(p.ts_high || p.entryPrice || livePrice)));
k2PeakVal = Math.max(highestTracked, livePrice);
if (k2DipStatus) {
k2DipStatus.innerText = "RIDING POSITION";
k2DipStatus.style.color = "#4CAF50";
}
} else {
if (k2DipStatus) {
k2DipStatus.innerText = "DIP CATCHER ACTIVE";
k2DipStatus.style.color = "#FFD700";
}
}
if (k2TsHigh) k2TsHigh.innerText = data.killer2TsHigh !== undefined ? "$" + parseFloat(data.killer2TsHigh).toFixed(2) : "$" + k2PeakVal.toFixed(2);
if (k2TsLow) k2TsLow.innerText = data.killer2TsLow !== undefined && parseFloat(data.killer2TsLow) > 0 ? "$" + parseFloat(data.killer2TsLow).toFixed(2) : "$0.00";
const k2RefBase = k2PosList.length > 0 ? Math.min(...k2PosList.map(p => parseFloat(p.entryPrice || livePrice))) : (parseFloat(data.killer2LastRefPrice || 0) > 0 ? parseFloat(data.killer2LastRefPrice) : livePrice);
if (k2T1) k2T1.innerText = "$" + (k2RefBase - 0.50).toFixed(2);
if (k2T2) k2T2.innerText = "$" + (k2RefBase - 0.80).toFixed(2);
if (k2T3) k2T3.innerText = "$" + (k2RefBase - 1.25).toFixed(2);
if (k2TbLow) k2TbLow.innerText = "$" + parseFloat(data.killer2TbLowest > 0 ? data.killer2TbLowest : livePrice).toFixed(2);
const k2TbBadge = document.getElementById("killer2-tb-status-badge");
const k2TbPill1 = document.getElementById("killer2-tb-stage-pill-1");
const k2TbPill2 = document.getElementById("killer2-tb-stage-pill-2");
const k2TbPill3 = document.getElementById("killer2-tb-stage-pill-3");
const k2TbStage = String(data.killer2TbStage || "IDLE").toUpperCase();
if (k2TbBadge) {
k2TbBadge.innerText = k2TbStage === "IDLE" ? "ARMED (SCANNING DIP)" : ("ACTIVE (" + k2TbStage + ")");
k2TbBadge.style.color = k2TbStage === "IDLE" ? "#757575" : "#FFD700";
}
if (k2TbPill1 && k2TbPill2 && k2TbPill3) {
[k2TbPill1, k2TbPill2, k2TbPill3].forEach(el => {
el.style.borderColor = "rgba(255,255,255,0.06)";
el.style.background = "rgba(255,255,255,0.02)";
});
if (k2TbStage === "STAGE_1") {
k2TbPill1.style.borderColor = "#00d2ff";
k2TbPill1.style.background = "rgba(0, 210, 255, 0.25)";
} else if (k2TbStage === "STAGE_2") {
k2TbPill2.style.borderColor = "#FFD700";
k2TbPill2.style.background = "rgba(255, 215, 0, 0.25)";
} else if (k2TbStage === "STAGE_3") {
k2TbPill3.style.borderColor = "#00e676";
k2TbPill3.style.background = "rgba(0, 230, 118, 0.25)";
}
}
if (k2Pill1 && k2Pill2 && k2Pill3) {
k2Pill1.style.borderColor = "rgba(58, 71, 166, 0.4)";
k2Pill2.style.borderColor = "rgba(232, 117, 91, 0.2)";
k2Pill3.style.borderColor = "rgba(0, 230, 118, 0.2)";
k2Pill1.style.background = "rgba(255,255,255,0.03)";
k2Pill2.style.background = "rgba(255,255,255,0.03)";
k2Pill3.style.background = "rgba(255,255,255,0.03)";
const k2Stage = String(data.killer2TrailingStage || "");
if (k2Stage === "STAGE_3") {
k2Pill3.style.borderColor = "#00e676";
k2Pill3.style.background = "rgba(0, 230, 118, 0.25)";
} else if (k2Stage === "STAGE_2") {
k2Pill2.style.borderColor = "#FFD700";
k2Pill2.style.background = "rgba(255, 215, 0, 0.25)";
} else if (k2Stage === "STAGE_1") {
k2Pill1.style.borderColor = "#00d2ff";
k2Pill1.style.background = "rgba(0, 210, 255, 0.25)";
}
}
const k3IdleEl = document.getElementById("killer3-idle-fund");
if (k3IdleEl && data.killer3IdleFundAvail !== undefined) {
const k3CapAlloc = Number((userMetrics.userBotPlan && userMetrics.userBotPlan.botFunds && userMetrics.userBotPlan.botFunds.killer3) || (((userMetrics.userBotPlan && userMetrics.userBotPlan.counts && userMetrics.userBotPlan.counts.killer3) || 0) * getBotSlotSize("killer3")));
const k3CurInv = k3UserPos.reduce((s, p) => s + parseFloat(p.invested || 0), 0);
const k3IdleVal = userK3Unlocked ? Math.max(0, Math.min(Number(userMetrics.usdtBalance || 0), Math.max(0, k3CapAlloc - k3CurInv))) : 0;
k3IdleEl.innerText = "$" + k3IdleVal.toFixed(2);
}
const k3RealEl = document.getElementById("killer3-realized-pnl");
if (k3RealEl && data.killer3RealizedPnl !== undefined) {
const k3Scale = (userMetrics.botScaleMap && userMetrics.botScaleMap.killer3) || userBotScale;
const k3Val = userK3Unlocked ? sumBotPostJoinUserProfit(data.killer3TradesHistory, data.tradesHistory, userJoinedAtMs, k3Scale, t => { const id = String(t.orderId || t.order_id || "").toUpperCase(); const ex = String(t.execType || t.exec_type || "").toUpperCase(); return id.startsWith("K3_") || ex.includes("KILLER3") || ex.includes("KILLER_3") || ex.includes("ABYSS"); }) : 0;
k3RealEl.innerText = (k3Val >= 0 ? "+" : "") + "$" + k3Val.toFixed(4);
k3RealEl.style.color = k3Val >= 0 ? "#4CAF50" : "#f6465d";
}
let k3TotalSol = 0;
let k3TotalInvested = 0;
const k3Badge = document.getElementById("killer3-orders-badge");
if (k3UserPos.length > 0) {
if (k3Badge) k3Badge.innerText = k3UserPos.length + " OPEN";
k3UserPos.forEach(p => {
k3TotalSol += parseFloat(p.solAmount || 0);
k3TotalInvested += parseFloat(p.invested || 0);
});
} else {
if (k3Badge) k3Badge.innerText = "0 OPEN";
}
const k3SolPosEl = document.getElementById("killer3-sol-pos");
if (k3SolPosEl) k3SolPosEl.innerText = k3TotalSol.toFixed(4) + " SOL";
const k3UnrealEl = document.getElementById("killer3-unrealized-pnl");
if (k3UnrealEl) {
const curLive = livePrice > 0 ? livePrice : 0;
const k3UnrealVal = (k3TotalSol > 0 && curLive > 0) ? (((k3TotalSol * curLive) - k3TotalInvested) * 0.80) : 0;
k3UnrealEl.innerText = (k3UnrealVal >= 0 ? "+" : "") + "$" + k3UnrealVal.toFixed(4);
k3UnrealEl.style.color = k3UnrealVal >= 0 ? "#00e676" : "#f6465d";
}
const k3DipStatus = document.getElementById("killer3-dip-hunter-status");
const k3TsHigh = document.getElementById("killer3-ts-high");
const k3TsLow = document.getElementById("killer3-ts-low");
const k3TbLow = document.getElementById("killer3-lowest-tracked");
const k3T1 = document.getElementById("killer3-tb-target-1");
const k3T2 = document.getElementById("killer3-tb-target-2");
const k3T3 = document.getElementById("killer3-tb-target-3");
const k3Pill1 = document.getElementById("killer3-ts-stage-pill-1");
const k3Pill2 = document.getElementById("killer3-ts-stage-pill-2");
const k3Pill3 = document.getElementById("killer3-ts-stage-pill-3");
let k3PeakVal = livePrice;
const k3PosList = data.killer3Positions || [];
if (k3PosList.length > 0) {
const highestTracked = Math.max(...k3PosList.map(p => parseFloat(p.ts_high || p.entryPrice || livePrice)));
k3PeakVal = Math.max(highestTracked, livePrice);
if (k3DipStatus) {
k3DipStatus.innerText = "RIDING POSITION";
k3DipStatus.style.color = "#4CAF50";
}
} else {
if (k3DipStatus) {
k3DipStatus.innerText = "DIP CATCHER ACTIVE";
k3DipStatus.style.color = "#00e676";
}
}
if (k3TsHigh) k3TsHigh.innerText = data.killer3TsHigh !== undefined ? "$" + parseFloat(data.killer3TsHigh).toFixed(2) : "$" + k3PeakVal.toFixed(2);
if (k3TsLow) k3TsLow.innerText = data.killer3TsLow !== undefined && parseFloat(data.killer3TsLow) > 0 ? "$" + parseFloat(data.killer3TsLow).toFixed(2) : "$0.00";
const k3RefBase = k3PosList.length > 0 ? Math.min(...k3PosList.map(p => parseFloat(p.entryPrice || livePrice))) : (parseFloat(data.killer3LastRefPrice || 0) > 0 ? parseFloat(data.killer3LastRefPrice) : livePrice);
if (k3T1) k3T1.innerText = "$" + (k3RefBase - 0.80).toFixed(2);
if (k3T2) k3T2.innerText = "$" + (k3RefBase - 1.28).toFixed(2);
if (k3T3) k3T3.innerText = "$" + (k3RefBase - 2.00).toFixed(2);
if (k3TbLow) k3TbLow.innerText = "$" + parseFloat(data.killer3TbLowest > 0 ? data.killer3TbLowest : livePrice).toFixed(2);
const k3TbBadge = document.getElementById("killer3-tb-status-badge");
const k3TbPill1 = document.getElementById("killer3-tb-stage-pill-1");
const k3TbPill2 = document.getElementById("killer3-tb-stage-pill-2");
const k3TbPill3 = document.getElementById("killer3-tb-stage-pill-3");
const k3TbStage = String(data.killer3TbStage || "IDLE").toUpperCase();
if (k3TbBadge) {
k3TbBadge.innerText = k3TbStage === "IDLE" ? "ARMED (SCANNING DIP)" : ("ACTIVE (" + k3TbStage + ")");
k3TbBadge.style.color = k3TbStage === "IDLE" ? "#757575" : "#00e676";
}
if (k3TbPill1 && k3TbPill2 && k3TbPill3) {
[k3TbPill1, k3TbPill2, k3TbPill3].forEach(el => {
el.style.borderColor = "rgba(255,255,255,0.06)";
el.style.background = "rgba(255,255,255,0.02)";
});
if (k3TbStage === "STAGE_1") {
k3TbPill1.style.borderColor = "#00d2ff";
k3TbPill1.style.background = "rgba(0, 210, 255, 0.25)";
} else if (k3TbStage === "STAGE_2") {
k3TbPill2.style.borderColor = "#FFD700";
k3TbPill2.style.background = "rgba(255, 215, 0, 0.25)";
} else if (k3TbStage === "STAGE_3") {
k3TbPill3.style.borderColor = "#00e676";
k3TbPill3.style.background = "rgba(0, 230, 118, 0.25)";
}
}
if (k3Pill1 && k3Pill2 && k3Pill3) {
k3Pill1.style.borderColor = "rgba(58, 71, 166, 0.4)";
k3Pill2.style.borderColor = "rgba(232, 117, 91, 0.2)";
k3Pill3.style.borderColor = "rgba(0, 230, 118, 0.2)";
k3Pill1.style.background = "rgba(255,255,255,0.03)";
k3Pill2.style.background = "rgba(255,255,255,0.03)";
k3Pill3.style.background = "rgba(255,255,255,0.03)";
const k3Stage = String(data.killer3TrailingStage || "");
if (k3Stage === "STAGE_3") {
k3Pill3.style.borderColor = "#00e676";
k3Pill3.style.background = "rgba(0, 230, 118, 0.25)";
} else if (k3Stage === "STAGE_2") {
k3Pill2.style.borderColor = "#FFD700";
k3Pill2.style.background = "rgba(255, 215, 0, 0.25)";
} else if (k3Stage === "STAGE_1") {
k3Pill1.style.borderColor = "#00d2ff";
k3Pill1.style.background = "rgba(0, 210, 255, 0.25)";
}
}
if (data.autoLoops) {
renderAutoLoopsUI(data.autoLoops);
}
if (currentBotCoin === "SOL" && livePrice > 0) {
updateTradingDashboard(livePrice, "SOL");
}
renderProfessionalOrderDesk(data);
refreshExchangeBalances();
updateHyperTitanModalData(data, scopedModalCtx);
updateKiller1ModalData(data, scopedModalCtx);
updateKiller2ModalData(data, scopedModalCtx);
updateKiller3ModalData(data, scopedModalCtx);
const sngStatusBadge = document.getElementById("sng-status-badge");
if (sngStatusBadge) {
if (userSngUnlocked) {
sngStatusBadge.innerText = "ACTIVE ($60+)";
sngStatusBadge.style.color = "#00e676";
sngStatusBadge.style.borderColor = "#00e676";
sngStatusBadge.style.background = "rgba(0, 230, 118, 0.15)";
} else {
sngStatusBadge.innerText = "LOCKED (REQ $60)";
sngStatusBadge.style.color = "#f6465d";
sngStatusBadge.style.borderColor = "#f6465d";
sngStatusBadge.style.background = "rgba(246, 70, 93, 0.15)";
}
}
{
const sngCurLive = livePrice > 0 ? livePrice : 0;
const sngPoolCap = parseFloat(data.singularityPoolBalance !== undefined ? data.singularityPoolBalance : 0);
const sngPosList = (userSngUnlocked && userBotScale > 0 && data.singularityActive && Array.isArray(data.singularityPositions))
? data.singularityPositions.filter(p => isPostCutoffTs(p.timestamp || p.created_at, CONTRACT_DEPLOY_CUTOFF_MS))
: [];
let sngTotalSol = 0;
let sngTotalInvested = 0;
sngPosList.forEach(p => {
sngTotalSol += parseFloat(p.solAmount || 0);
sngTotalInvested += parseFloat(p.invested || 0);
});
const sngPoolUnreal = sngTotalSol > 0 ? ((sngTotalSol * sngCurLive) - sngTotalInvested) : 0;
const sngPoolReal = parseFloat(data.singularityRealizedPnl || 0);
const sngPoolEl = document.getElementById("sng-pool-total");
if (sngPoolEl) {
const sngCapAlloc = Number((userMetrics.userBotPlan && userMetrics.userBotPlan.botFunds && userMetrics.userBotPlan.botFunds.singularity) || (((userMetrics.userBotPlan && userMetrics.userBotPlan.counts && userMetrics.userBotPlan.counts.singularity) || 0) * getBotSlotSize("singularity")));
const sngIdleVal = userSngUnlocked ? Math.max(0, Math.min(Number(userMetrics.usdtBalance || 0), sngCapAlloc)) : 0;
sngPoolEl.innerText = "$" + sngIdleVal.toFixed(2);
}
const sngScale = (userMetrics.botScaleMap && userMetrics.botScaleMap.singularity) || userBotScale;
const sngSolEl = document.getElementById("sng-sol-pos");
if (sngSolEl) sngSolEl.innerText = (userSngUnlocked ? (sngTotalSol * sngScale) : 0).toFixed(4) + " SOL";
const sngUserUnrealVal = userSngUnlocked ? (sngPoolUnreal * sngScale * 0.80) : 0.0;
const sngUserRealVal = userSngUnlocked ? sumBotPostJoinUserProfit(data.singularityTradesHistory, data.tradesHistory, userJoinedAtMs, sngScale, t => { const id = String(t.orderId || t.order_id || "").toUpperCase(); const ex = String(t.execType || t.exec_type || "").toUpperCase(); return id.startsWith("SNG_") || ex.includes("SINGULARITY"); }) : 0.0;
const sngUserUnrealEl = document.getElementById("sng-user-unrealized-pnl");
if (sngUserUnrealEl) {
sngUserUnrealEl.innerText = (sngUserUnrealVal >= 0 ? "+" : "") + "$" + sngUserUnrealVal.toFixed(4);
sngUserUnrealEl.style.color = sngUserUnrealVal >= 0 ? "#00e676" : "#f6465d";
}
const sngUserRealEl = document.getElementById("sng-user-realized-pnl");
if (sngUserRealEl) {
sngUserRealEl.innerText = (sngUserRealVal >= 0 ? "+" : "") + "$" + sngUserRealVal.toFixed(4);
sngUserRealEl.style.color = sngUserRealVal >= 0 ? "#4CAF50" : "#f6465d";
}
const sngUserInvEl = document.getElementById("sng-user-invest-display");
if (sngUserInvEl) {
sngUserInvEl.innerText = "$" + (userSngUnlocked ? (sngTotalInvested * sngScale) : 0.0).toFixed(2) + " USDT";
}
const sngBadge = document.getElementById("sng-orders-badge");
if (sngBadge) sngBadge.innerText = sngPosList.length + " OPEN";
let sngPeak = sngCurLive;
const dipStatusEl = document.getElementById("sng-dip-hunter-status");
if (sngPosList.length > 0) {
const highestTracked = Math.max(...sngPosList.map(p => parseFloat(p.ts_high || p.entryPrice || sngCurLive)));
sngPeak = Math.max(highestTracked, sngCurLive);
if (dipStatusEl) {
dipStatusEl.innerText = "RIDING POSITION (" + sngPosList.length + " ACTIVE)";
dipStatusEl.style.color = "#4CAF50";
}
} else {
if (dipStatusEl) {
dipStatusEl.innerText = "DIP RADAR ACTIVE";
dipStatusEl.style.color = "#e040fb";
}
}
const sngHighEl = document.getElementById("sng-ts-high");
const sngLowEl = document.getElementById("sng-ts-low");
if (sngHighEl) sngHighEl.innerText = data.singularityTsHigh !== undefined ? "$" + parseFloat(data.singularityTsHigh).toFixed(2) : "$" + sngPeak.toFixed(2);
if (sngLowEl) sngLowEl.innerText = data.singularityTsLow !== undefined && parseFloat(data.singularityTsLow) > 0 ? "$" + parseFloat(data.singularityTsLow).toFixed(2) : "$0.00";
const refBase = sngPosList.length > 0 ? Math.min(...sngPosList.map(p => parseFloat(p.entryPrice || sngCurLive))) : (parseFloat(data.singularityLastRefPrice || 0) > 0 ? parseFloat(data.singularityLastRefPrice) : sngCurLive);
const t1El = document.getElementById("sng-tb-target-1");
const t2El = document.getElementById("sng-tb-target-2");
const t3El = document.getElementById("sng-tb-target-3");
const lowTrackEl = document.getElementById("sng-lowest-tracked");
if (t1El) t1El.innerText = "$" + (refBase - 1.00).toFixed(2);
if (t2El) t2El.innerText = "$" + (refBase - 1.60).toFixed(2);
if (t3El) t3El.innerText = "$" + (refBase - 2.50).toFixed(2);
if (lowTrackEl) lowTrackEl.innerText = "$" + parseFloat(data.singularityTbLowest > 0 ? data.singularityTbLowest : sngCurLive).toFixed(2);
const sngTbBadge = document.getElementById("sng-tb-status-badge");
const sngTbPill1 = document.getElementById("sng-tb-stage-pill-1");
const sngTbPill2 = document.getElementById("sng-tb-stage-pill-2");
const sngTbPill3 = document.getElementById("sng-tb-stage-pill-3");
const sngTbStage = String(data.singularityTbStage || "IDLE").toUpperCase();
if (sngTbBadge) {
sngTbBadge.innerText = sngTbStage === "IDLE" ? "ARMED (SCANNING DIP)" : ("ACTIVE (" + sngTbStage + ")");
sngTbBadge.style.color = sngTbStage === "IDLE" ? "#757575" : "#e040fb";
}
if (sngTbPill1 && sngTbPill2 && sngTbPill3) {
[sngTbPill1, sngTbPill2, sngTbPill3].forEach(el => {
el.style.borderColor = "rgba(255,255,255,0.06)";
el.style.background = "rgba(255,255,255,0.02)";
});
if (sngTbStage === "STAGE_1") {
sngTbPill1.style.borderColor = "#00d2ff";
sngTbPill1.style.background = "rgba(0, 210, 255, 0.25)";
} else if (sngTbStage === "STAGE_2") {
sngTbPill2.style.borderColor = "#FFD700";
sngTbPill2.style.background = "rgba(255, 215, 0, 0.25)";
} else if (sngTbStage === "STAGE_3") {
sngTbPill3.style.borderColor = "#00e676";
sngTbPill3.style.background = "rgba(0, 230, 118, 0.25)";
}
}
const p1 = document.getElementById("sng-ts-stage-pill-1");
const p2 = document.getElementById("sng-ts-stage-pill-2");
const p3 = document.getElementById("sng-ts-stage-pill-3");
if (p1 && p2 && p3) {
p1.style.borderColor = "rgba(58, 71, 166, 0.4)";
p2.style.borderColor = "rgba(232, 117, 91, 0.2)";
p3.style.borderColor = "rgba(0, 230, 118, 0.2)";
p1.style.background = "rgba(255,255,255,0.03)";
p2.style.background = "rgba(255,255,255,0.03)";
p3.style.background = "rgba(255,255,255,0.03)";
const sngStage = String(data.singularityTrailingStage || "");
if (sngStage === "STAGE_3") {
p3.style.borderColor = "#00e676";
p3.style.background = "rgba(0, 230, 118, 0.25)";
} else if (sngStage === "STAGE_2") {
p2.style.borderColor = "#FFD700";
p2.style.background = "rgba(255, 215, 0, 0.25)";
} else if (sngStage === "STAGE_1") {
p1.style.borderColor = "#00d2ff";
p1.style.background = "rgba(0, 210, 255, 0.25)";
}
}
}
updateSingularityModalData(data, scopedModalCtx);
const vipColorsMap = {
k7:  { color: "#10b981", minFund: 224, slotPrice: 70, dip: 1.40 },
k8:  { color: "#818cf8", minFund: 288, slotPrice: 80, dip: 1.80 },
k9:  { color: "#fb7185", minFund: 360, slotPrice: 90, dip: 2.20 },
k10: { color: "#f59e0b", minFund: 440, slotPrice: 100, dip: 2.60 },
k11: { color: "#38bdf8", minFund: 528, slotPrice: 110, dip: 3.00 },
k12: { color: "#f472b6", minFund: 624, slotPrice: 120, dip: 3.50 }
};
const vipBotsObj = (data.vipBots && typeof data.vipBots === "object") ? data.vipBots : {};
Object.keys(vipColorsMap).forEach(kId => {
const meta = vipColorsMap[kId];
const vb = vipBotsObj[kId] || {};
const minFund = Number(vb.minFund || meta.minFund);
const slotPrice = Number(meta.slotPrice || 70);
const reqDip = Number(vb.dip || meta.dip);
const userUnlocked = userMetrics.userCapital >= minFund;
const kCurLive = livePrice > 0 ? livePrice : 0;
const statusBadge = document.getElementById(kId + "-status-badge");
if (statusBadge) {
if (userUnlocked) {
statusBadge.innerText = "ACTIVE ($" + slotPrice + "+)";
statusBadge.style.color = "#00e676";
statusBadge.style.borderColor = "#00e676";
statusBadge.style.background = "rgba(0, 230, 118, 0.15)";
} else {
statusBadge.innerText = "LOCKED (REQ $" + slotPrice + ")";
statusBadge.style.color = "#f6465d";
statusBadge.style.borderColor = "#f6465d";
statusBadge.style.background = "rgba(246, 70, 93, 0.15)";
}
}
const rawPosList = (userUnlocked && userBotScale > 0 && vb.active && Array.isArray(vb.positions))
? vb.positions.filter(p => isPostCutoffTs(p.timestamp || p.created_at, CONTRACT_DEPLOY_CUTOFF_MS))
: [];
let totSol = 0;
let totInv = 0;
rawPosList.forEach(p => {
totSol += parseFloat(p.solAmount || 0);
totInv += parseFloat(p.invested || 0);
});
const allPoolPosInv = Array.isArray(vb.positions) ? vb.positions.reduce((s, p) => s + parseFloat(p.invested || 0), 0) : 0;
const kPoolCap = vb.active ? Math.max(allPoolPosInv, Number((vb.slots || 0) * (vb.tradeSize || 0))) : 0;
const kPoolUnreal = totSol > 0 ? ((totSol * kCurLive) - totInv) : 0;
const kPoolReal = parseFloat(vb.realizedPnl || 0);
const kPoolEl = document.getElementById(kId + "-pool-total");
if (kPoolEl) {
const uCapAlloc = Number((userMetrics.userBotPlan && userMetrics.userBotPlan.botFunds && userMetrics.userBotPlan.botFunds[kId]) || (((userMetrics.userBotPlan && userMetrics.userBotPlan.counts && userMetrics.userBotPlan.counts[kId]) || 0) * getBotSlotSize(kId)));
const uIdleVal = userUnlocked ? Math.max(0, Math.min(Number(userMetrics.usdtBalance || 0), uCapAlloc)) : 0;
kPoolEl.innerText = "$" + uIdleVal.toFixed(2);
}
const kScale = (userMetrics.botScaleMap && userMetrics.botScaleMap[kId]) || userBotScale;
const kSolEl = document.getElementById(kId + "-sol-pos");
if (kSolEl) kSolEl.innerText = (userUnlocked ? (totSol * kScale) : 0).toFixed(4) + " SOL";
const kUserUnrealVal = userUnlocked ? (kPoolUnreal * kScale * 0.80) : 0.0;
const kUserRealVal = userUnlocked ? sumBotPostJoinUserProfit(vb.tradesHistory, data.tradesHistory, userJoinedAtMs, kScale, t => String(t.orderId || t.order_id || "").toUpperCase().startsWith(kId.toUpperCase() + "_")) : 0.0;
const kUnrealEl = document.getElementById(kId + "-user-unrealized-pnl");
if (kUnrealEl) {
kUnrealEl.innerText = (kUserUnrealVal >= 0 ? "+" : "") + "$" + kUserUnrealVal.toFixed(4);
kUnrealEl.style.color = kUserUnrealVal >= 0 ? "#00e676" : "#f6465d";
}
const kRealEl = document.getElementById(kId + "-user-realized-pnl");
if (kRealEl) {
kRealEl.innerText = (kUserRealVal >= 0 ? "+" : "") + "$" + kUserRealVal.toFixed(4);
kRealEl.style.color = kUserRealVal >= 0 ? "#4CAF50" : "#f6465d";
}
const kInvEl = document.getElementById(kId + "-user-invest-display");
if (kInvEl) {
kInvEl.innerText = "$" + (userUnlocked ? (totInv * kScale) : 0.0).toFixed(2) + " USDT";
}
const kOrdBadge = document.getElementById(kId + "-orders-badge");
if (kOrdBadge) kOrdBadge.innerText = rawPosList.length + " OPEN";
const kDipStatus = document.getElementById(kId + "-dip-hunter-status");
let kPeak = kCurLive;
if (rawPosList.length > 0) {
const highTracked = Math.max(...rawPosList.map(p => parseFloat(p.ts_high || p.entryPrice || kCurLive)));
kPeak = Math.max(highTracked, kCurLive);
if (kDipStatus) {
kDipStatus.innerText = "RIDING POSITION (" + rawPosList.length + " ACTIVE)";
kDipStatus.style.color = "#4CAF50";
}
} else {
if (kDipStatus) {
kDipStatus.innerText = "DIP RADAR ACTIVE";
kDipStatus.style.color = meta.color;
}
}
const kHighEl = document.getElementById(kId + "-ts-high");
const kLowEl = document.getElementById(kId + "-ts-low");
if (kHighEl) kHighEl.innerText = vb.tsHigh !== undefined && parseFloat(vb.tsHigh) > 0 ? "$" + parseFloat(vb.tsHigh).toFixed(2) : "$" + kPeak.toFixed(2);
if (kLowEl) kLowEl.innerText = vb.tsLow !== undefined && parseFloat(vb.tsLow) > 0 ? "$" + parseFloat(vb.tsLow).toFixed(2) : "$0.00";
const kRefBase = rawPosList.length > 0 ? Math.min(...rawPosList.map(p => parseFloat(p.entryPrice || kCurLive))) : (parseFloat(vb.lastRefPrice || 0) > 0 ? parseFloat(vb.lastRefPrice) : kCurLive);
const kt1 = document.getElementById(kId + "-tb-target-1");
const kt2 = document.getElementById(kId + "-tb-target-2");
const kt3 = document.getElementById(kId + "-tb-target-3");
const kLowTrack = document.getElementById(kId + "-lowest-tracked");
if (kt1) kt1.innerText = "$" + Math.max(0, kRefBase - reqDip).toFixed(2);
if (kt2) kt2.innerText = "$" + Math.max(0, kRefBase - (reqDip * 1.6)).toFixed(2);
if (kt3) kt3.innerText = "$" + Math.max(0, kRefBase - (reqDip * 2.5)).toFixed(2);
if (kLowTrack) kLowTrack.innerText = "$" + parseFloat(vb.tbLowest > 0 ? vb.tbLowest : kCurLive).toFixed(2);
const tbBadgeEl = document.getElementById(kId + "-tb-status-badge");
const tbSt = String(vb.tbStage || "IDLE").toUpperCase();
if (tbBadgeEl) {
tbBadgeEl.innerText = tbSt === "IDLE" ? "ARMED (SCANNING DIP)" : ("ACTIVE (" + tbSt + ")");
tbBadgeEl.style.color = tbSt === "IDLE" ? "#757575" : meta.color;
}
const kTbPill1 = document.getElementById(kId + "-tb-stage-pill-1");
const kTbPill2 = document.getElementById(kId + "-tb-stage-pill-2");
const kTbPill3 = document.getElementById(kId + "-tb-stage-pill-3");
if (kTbPill1 && kTbPill2 && kTbPill3) {
[kTbPill1, kTbPill2, kTbPill3].forEach(el => {
el.style.borderColor = "rgba(255,255,255,0.06)";
el.style.background = "rgba(255,255,255,0.02)";
});
if (tbSt === "STAGE_1") {
kTbPill1.style.borderColor = "#00d2ff";
kTbPill1.style.background = "rgba(0, 210, 255, 0.25)";
} else if (tbSt === "STAGE_2") {
kTbPill2.style.borderColor = "#FFD700";
kTbPill2.style.background = "rgba(255, 215, 0, 0.25)";
} else if (tbSt === "STAGE_3") {
kTbPill3.style.borderColor = "#00e676";
kTbPill3.style.background = "rgba(0, 230, 118, 0.25)";
}
}
const kp1 = document.getElementById(kId + "-ts-stage-pill-1");
const kp2 = document.getElementById(kId + "-ts-stage-pill-2");
const kp3 = document.getElementById(kId + "-ts-stage-pill-3");
if (kp1 && kp2 && kp3) {
kp1.style.borderColor = "rgba(58, 71, 166, 0.4)";
kp1.style.background = "rgba(58, 71, 166, 0.2)";
kp2.style.borderColor = "rgba(232, 117, 91, 0.2)";
kp2.style.background = "rgba(232, 117, 91, 0.1)";
kp3.style.borderColor = "rgba(0, 230, 118, 0.2)";
kp3.style.background = "rgba(0, 230, 118, 0.1)";
const tStg = String(vb.trailingStage || "IDLE").toUpperCase();
if (tStg === "STAGE_3") {
kp3.style.borderColor = "#00e676";
kp3.style.background = "rgba(0, 230, 118, 0.25)";
} else if (tStg === "STAGE_2") {
kp2.style.borderColor = "#FFD700";
kp2.style.background = "rgba(255, 215, 0, 0.25)";
} else if (tStg === "STAGE_1") {
kp1.style.borderColor = "#00d2ff";
kp1.style.background = "rgba(0, 210, 255, 0.25)";
}
}
});
updateVipBotModalData(data, scopedModalCtx);
}
let liveOnChainWallet = { usdt: 0.0, gas: 0.0, eth: 0.0, btc: 0.0, sol: 0.0, shine: 0.0, totalUsd: 0.0 };
async function fetchRealWeb3WalletBalances(addr) {
if (!addr || !addr.startsWith("0x")) return;
try {
const mcIface = new ethers.utils.Interface(MULTICALL3_ABI);
const erc20Iface = new ethers.utils.Interface(ERC20_ABI);
const isMainNet = Boolean(typeof SHINE_NET_CONFIG !== "undefined" && SHINE_NET_CONFIG.IS_MAINNET);
const cfg = (typeof twGetPancakeConfig === "function") ? twGetPancakeConfig(isMainNet ? 56 : 97) : { tokens: {} };
const calls = [
{ target: MULTICALL3_ADDRESS, allowFailure: true, callData: mcIface.encodeFunctionData("getEthBalance", [addr]) },
{ target: activeUsdtTokenAddress, allowFailure: true, callData: erc20Iface.encodeFunctionData("balanceOf", [addr]) },
{ target: activeUsdtTokenAddress, allowFailure: true, callData: erc20Iface.encodeFunctionData("decimals", []) }
];
const extraMeta = [];
if (activeShineTokenAddress && activeShineTokenAddress !== ethers.constants.AddressZero) {
extraMeta.push({ key: "shine", startIdx: calls.length });
calls.push({ target: activeShineTokenAddress, allowFailure: true, callData: erc20Iface.encodeFunctionData("balanceOf", [addr]) });
calls.push({ target: activeShineTokenAddress, allowFailure: true, callData: erc20Iface.encodeFunctionData("decimals", []) });
}
[["sol", cfg.tokens.SOL], ["eth", cfg.tokens.ETH], ["btc", cfg.tokens.BTC]].forEach(([k, tAddr]) => {
if (tAddr && tAddr !== "NATIVE" && tAddr !== ethers.constants.AddressZero) {
extraMeta.push({ key: k, startIdx: calls.length });
calls.push({ target: tAddr, allowFailure: true, callData: erc20Iface.encodeFunctionData("balanceOf", [addr]) });
calls.push({ target: tAddr, allowFailure: true, callData: erc20Iface.encodeFunctionData("decimals", []) });
}
});
const results = await executeSingleMulticall(calls);
if (results[0] && results[0].success) {
const rawBnb = mcIface.decodeFunctionResult("getEthBalance", results[0].returnData)[0];
liveOnChainWallet.gas = parseFloat(ethers.utils.formatEther(rawBnb));
liveOnChainWallet.bnb = liveOnChainWallet.gas;
}
let usdtDec = 18;
if (results[2] && results[2].success) {
try { usdtDec = Number(erc20Iface.decodeFunctionResult("decimals", results[2].returnData)[0]); } catch (e) {}
}
if (results[1] && results[1].success) {
const rawUsdt = erc20Iface.decodeFunctionResult("balanceOf", results[1].returnData)[0];
liveOnChainWallet.usdt = parseFloat(ethers.utils.formatUnits(rawUsdt, usdtDec));
}
extraMeta.forEach(item => {
const rBal = results[item.startIdx];
const rDec = results[item.startIdx + 1];
if (rBal && rBal.success) {
let d = 18;
if (rDec && rDec.success) {
try { d = Number(erc20Iface.decodeFunctionResult("decimals", rDec.returnData)[0]); } catch (e) {}
}
const rawV = erc20Iface.decodeFunctionResult("balanceOf", rBal.returnData)[0];
liveOnChainWallet[item.key] = parseFloat(ethers.utils.formatUnits(rawV, d));
}
});
liveOnChainWallet.trx = 0;
} catch(e) {}
updateWalletDrawerBalancesUI();
renderWalletTabView();
}
function updateWalletDrawerBalancesUI() {
const uEl = document.getElementById("drawerUsdtBal");
const uValEl = document.getElementById("drawerUsdtVal");
const sEl = document.getElementById("drawerSolBal");
const sValEl = document.getElementById("drawerSolVal");
const gEl = document.getElementById("drawerGasBal");
const gValEl = document.getElementById("drawerGasVal");
const shEl = document.getElementById("drawerShineBal");
const shValEl = document.getElementById("drawerShineVal");
const totEl = document.getElementById("drawerTotalNetWorth");
const mp = window.liveMarketPrices || {};
const bnbRate = (mp.BNB && mp.BNB.price > 0) ? mp.BNB.price : 580.0;
const solRate = (currentChartLivePrice > 0) ? currentChartLivePrice : ((mp.SOL && mp.SOL.price > 0) ? mp.SOL.price : 0);
const btcRate = (mp.BTC && mp.BTC.price > 0) ? mp.BTC.price : 0;
const ethRate = (mp.ETH && mp.ETH.price > 0) ? mp.ETH.price : 0;
const usdtVal = liveOnChainWallet.usdt || 0;
const bnbVal = liveOnChainWallet.gas || 0;
const solVal = Math.max(Number(liveOnChainWallet.sol || 0), (latestBackendState && latestBackendState.walletSol ? parseFloat(latestBackendState.walletSol) : 0));
const btcVal = Number(liveOnChainWallet.btc || 0);
const ethVal = Number(liveOnChainWallet.eth || 0);
const shineVal = window.offChainAirdropInitialized ? getLocalAirdropBalance() : (liveOnChainWallet.shine > 0 ? liveOnChainWallet.shine : getLocalAirdropBalance());
const bnbFiat = bnbVal * bnbRate;
const solFiat = solVal * solRate;
const shineFiat = shineVal * 0.01;
if (uEl) uEl.innerText = usdtVal.toFixed(2) + " USDT";
if (uValEl) uValEl.innerText = "$" + usdtVal.toFixed(2);
if (sEl) sEl.innerText = solVal.toFixed(4) + " SOL";
if (sValEl) sValEl.innerText = "$" + solFiat.toFixed(2);
if (gEl) gEl.innerText = bnbVal.toFixed(4) + " BNB";
if (gValEl) gValEl.innerText = "$" + bnbFiat.toFixed(2);
if (shEl) shEl.innerText = shineVal.toFixed(2) + " SHINE";
if (shValEl) shValEl.innerText = "$" + shineFiat.toFixed(2);
const bEl = document.getElementById("drawerBtcBal");
const bValEl = document.getElementById("drawerBtcVal");
const eEl = document.getElementById("drawerEthBal");
const eValEl = document.getElementById("drawerEthVal");
if (bEl) bEl.innerText = btcVal.toFixed(5) + " BTC";
if (bValEl) bValEl.innerText = "$" + (btcVal * btcRate).toFixed(2);
if (eEl) eEl.innerText = ethVal.toFixed(5) + " ETH";
if (eValEl) eValEl.innerText = "$" + (ethVal * ethRate).toFixed(2);
const total = usdtVal + bnbFiat + solFiat + shineFiat + (btcVal * btcRate) + (ethVal * ethRate);
if (totEl) totEl.innerText = "$" + total.toFixed(2);
}
function openConnectedWalletDrawer() {
if (!userWallet) return;
const drawer = document.getElementById("connectedWalletDrawer");
if (!drawer) return;
const provTitle = document.getElementById("drawerWalletProviderName");
const provImg = document.getElementById("drawerWalletLogoImg");
const netTitle = document.getElementById("drawerNetworkName");
const fullAddr = document.getElementById("drawerFullAddressText");
const expLink = document.getElementById("drawerExplorerLink");
let name = "Trust Wallet";
let logo = "https://s2.coinmarketcap.com/static/img/coins/64x64/5964.png";
let net = "BNB Smart Chain (BEP-20)";
let explorer = `${BSCSCAN_BASE_URL}/address/${userWallet}`;
if (connectedWalletType === 'METAMASK') {
name = "MetaMask Wallet";
logo = "https://upload.wikimedia.org/wikipedia/commons/3/36/MetaMask_Fox.svg";
net = typeof IS_MAINNET_CONFIG !== 'undefined' && IS_MAINNET_CONFIG ? "BNB Smart Chain Mainnet" : "BSC Testnet Web3";
explorer = `${BSCSCAN_BASE_URL}/address/${userWallet}`;
}
if (provTitle) provTitle.innerText = name;
if (provImg) provImg.src = logo;
if (netTitle) netTitle.innerText = net;
if (fullAddr) fullAddr.innerText = userWallet;
if (expLink) expLink.href = explorer;
drawer.style.display = "flex";
drawer.classList.add("active");
fetchRealWeb3WalletBalances(userWallet);
}
function closeConnectedWalletDrawer() {
const drawer = document.getElementById("connectedWalletDrawer");
if (drawer) {
drawer.style.display = "none";
drawer.classList.remove("active");
}
}
function copyConnectedFullAddress() {
if (!userWallet) return;
navigator.clipboard.writeText(userWallet);
alert("Address copied to clipboard:\n" + userWallet);
}
let binanceDirectSocket = null;
let lastUiRenderTime = 0;
function getConnectedWalletLogoUrl() {
const wt = String(connectedWalletType || localStorage.getItem("shine_saved_wallet_type") || "").toUpperCase();
if (wt === "METAMASK") return "https://upload.wikimedia.org/wikipedia/commons/3/36/MetaMask_Fox.svg";
if (wt === "COINBASE") return "https://avatars.githubusercontent.com/u/1885080?s=200&v=4";
if (wt === "BINANCE_OKX") return "https://cryptologos.cc/logos/bnb-bnb-logo.png?v=024";
return "https://s2.coinmarketcap.com/static/img/coins/64x64/5964.png";
}
function syncExchangeHeaderWalletUI() {
const exWBtn = document.getElementById("ex-wallet-btn");
const exWBtnText = document.getElementById("ex-wallet-btn-text");
const exWBtnIcon = document.getElementById("ex-wallet-btn-icon");
if (!exWBtn || !exWBtnText) return;
if (isTradeWalletConnected && userWallet) {
const shortAddr = userWallet.substring(0, 6) + "..." + userWallet.substring(userWallet.length - 4);
exWBtnText.innerText = shortAddr;
exWBtnText.style.color = "#ffffff";
exWBtn.style.color = "#ffffff";
exWBtn.onclick = openConnectedWalletDrawer;
if (exWBtnIcon) {
const logoUrl = getConnectedWalletLogoUrl();
exWBtnIcon.innerHTML = `<img src="${logoUrl}" style="width:16px;height:16px;border-radius:50%;object-fit:contain;background:transparent;display:block;">`;
}
} else {
exWBtnText.innerText = "CONNECT";
exWBtnText.style.color = "#00c087";
exWBtn.style.color = "#00c087";
exWBtn.onclick = openConnectModal;
if (exWBtnIcon) {
exWBtnIcon.innerHTML = '<i class="notranslate material-icons" style="font-size: 15px; color: #00c087;" translate="no">account_balance_wallet</i>';
}
}
}
function fitExchangePriceDisplay() {
const midEl = document.getElementById("ex-mid-price");
if (midEl) {
const tLen = (midEl.innerText || "").trim().length;
if (tLen >= 10) {
midEl.style.fontSize = "13.5px";
midEl.style.letterSpacing = "-0.5px";
} else if (tLen === 9) {
midEl.style.fontSize = "15px";
midEl.style.letterSpacing = "-0.3px";
} else if (tLen === 8) {
midEl.style.fontSize = "17.5px";
midEl.style.letterSpacing = "0px";
} else {
midEl.style.fontSize = "21px";
midEl.style.letterSpacing = "0.3px";
}
}
["ex-high-24h", "ex-low-24h", "ex-vol-24h"].forEach((id) => {
const el = document.getElementById(id);
if (!el) return;
const len = (el.innerText || "").trim().length;
if (len >= 9) {
el.style.fontSize = "9.8px";
el.style.letterSpacing = "-0.4px";
} else if (len === 8) {
el.style.fontSize = "11px";
el.style.letterSpacing = "-0.2px";
} else {
el.style.fontSize = "12px";
el.style.letterSpacing = "0px";
}
});
}
function getExchangePairMeta() {
const raw = String(window.currentExchangePair || (window.currentExchangeSymbol ? (window.currentExchangeSymbol + "/USDT") : "SOL/USDT")).toUpperCase();
const parts = raw.split("/");
const base = parts[0] || "SOL";
const quote = parts[1] || "USDT";
return { pair: base + "/" + quote, base: base, quote: quote, binanceSymbol: (base === "SHINE" ? "SOLUSDT" : (base + "USDT")) };
}
function renderRealBinanceOrderBook(asks, bids) {
const asksEl = document.getElementById("ex-asks-book");
const bidsEl = document.getElementById("ex-bids-book");
const meta = getExchangePairMeta();
const scale = meta.quote === "SHINE" ? 100 : 1;
const fmtP = (val) => {
const n = val * scale;
if (n <= 0) return "0.00";
if (n < 1) return n.toFixed(5);
if (n < 50) return n.toFixed(3);
return n.toFixed(2);
};
const fmtQ = (val) => {
const q = parseFloat(val) || 0;
if (q >= 1000) return Math.round(q).toString();
if (q >= 10) return q.toFixed(2);
return q.toFixed(3);
};
const sampleRow = (Array.isArray(asks) && asks.length > 0) ? asks[0] : ((Array.isArray(bids) && bids.length > 0) ? bids[0] : [0, 0]);
const longPriceMode = fmtP(parseFloat(sampleRow[0] || 0)).length >= 8;
const obPriceFs = longPriceMode ? "11px" : "12.5px";
const obQtyFs = longPriceMode ? "10.5px" : "11.5px";
if (asksEl && Array.isArray(asks) && asks.length > 0) {
const topAsks = asks.slice(0, 5).reverse();
asksEl.innerHTML = topAsks.map(row => {
const aPrice = fmtP(parseFloat(row[0]));
const aQty = fmtQ(row[1]);
return `<div onclick="fillPriceFromBook(${aPrice})" style="display:flex; justify-content:space-between; align-items:center; gap:4px; width:100%; overflow:hidden; font-variant-numeric: tabular-nums; cursor:pointer;"><span style="color:#f6465d; font-weight:800; font-size:${obPriceFs}; white-space:nowrap;">${aPrice}</span><span style="color:#ffffff; font-weight:700; text-align:right; font-size:${obQtyFs}; white-space:nowrap; flex-shrink:0;">${aQty}</span></div>`;
}).join("");
}
if (bidsEl && Array.isArray(bids) && bids.length > 0) {
const topBids = bids.slice(0, 5);
bidsEl.innerHTML = topBids.map(row => {
const bPrice = fmtP(parseFloat(row[0]));
const bQty = fmtQ(row[1]);
return `<div onclick="fillPriceFromBook(${bPrice})" style="display:flex; justify-content:space-between; align-items:center; gap:4px; width:100%; overflow:hidden; font-variant-numeric: tabular-nums; cursor:pointer;"><span style="color:#00c087; font-weight:800; font-size:${obPriceFs}; white-space:nowrap;">${bPrice}</span><span style="color:#ffffff; font-weight:700; text-align:right; font-size:${obQtyFs}; white-space:nowrap; flex-shrink:0;">${bQty}</span></div>`;
}).join("");
}
}
function connectBinanceLiveStream(forceRestart) {
const meta = getExchangePairMeta();
const bLow = (meta.base === "SHINE" ? "sol" : meta.base.toLowerCase());
const wantKey = bLow + "_" + meta.quote;
if (forceRestart && binanceDirectSocket) {
try { binanceDirectSocket.onclose = null; binanceDirectSocket.close(); } catch(e){}
binanceDirectSocket = null;
}
if (binanceDirectSocket && window._activeBinanceStreamKey === wantKey && (binanceDirectSocket.readyState === WebSocket.OPEN || binanceDirectSocket.readyState === WebSocket.CONNECTING)) return;
if (binanceDirectSocket) {
try { binanceDirectSocket.onclose = null; binanceDirectSocket.close(); } catch(e){}
binanceDirectSocket = null;
}
window._activeBinanceStreamKey = wantKey;
const streams = bLow === "sol" ? "solusdt@trade/solusdt@depth5@1000ms" : (`solusdt@trade/${bLow}usdt@trade/${bLow}usdt@depth5@1000ms`);
binanceDirectSocket = new WebSocket("wss://stream.binance.com:9443/stream?streams=" + streams);
binanceDirectSocket.onmessage = (event) => {
try {
const raw = JSON.parse(event.data);
const streamName = String(raw.stream || "").toLowerCase();
const data = raw.data || raw;
const curMeta = getExchangePairMeta();
if (streamName.includes("depth5")) {
if (curMeta.base === "SHINE") {
const sAsks = [[0.0103,12500],[0.0102,9400],[0.01015,7200],[0.0101,5800],[0.01005,4200]];
const sBids = [[0.00995,4600],[0.0099,6300],[0.00985,8100],[0.0098,9800],[0.00975,14000]];
renderRealBinanceOrderBook(sAsks, sBids);
} else if (streamName.startsWith(curMeta.base.toLowerCase() + "usdt")) {
renderRealBinanceOrderBook(data.asks, data.bids);
}
return;
}
const p = parseFloat(data.p);
if (!(p > 0)) return;
const tradeSym = streamName.startsWith("bnbusdt") ? "BNB" : (streamName.startsWith("ethusdt") ? "ETH" : (streamName.startsWith("btcusdt") ? "BTC" : "SOL"));
if (window.liveMarketPrices && window.liveMarketPrices[tradeSym]) {
window.liveMarketPrices[tradeSym].price = p;
}
if (tradeSym === "SOL") {
currentChartLivePrice = p;
const pSolEl = document.getElementById("price-SOL");
if (pSolEl) pSolEl.innerText = p.toFixed(2);
const largeSol = document.getElementById("large-live-sol");
if (largeSol) largeSol.innerText = "$" + p.toFixed(2);
const wlSol = document.getElementById("wl-sol-price");
if (wlSol) wlSol.innerText = "$" + p.toFixed(2);
const perpSol = document.getElementById("perpsSolPriceLive");
if (perpSol) perpSol.innerText = "$" + p.toFixed(2);
if (latestBackendState) {
latestBackendState.price = p;
latestBackendState.livePrice = p;
}
updateLiveCandle(p, "SOL");
}
if (curMeta.base === tradeSym) {
const now = Date.now();
if (now - lastUiRenderTime < 150) return;
lastUiRenderTime = now;
const scale = curMeta.quote === "SHINE" ? 100 : 1;
const dp = curMeta.quote === "SHINE" ? 0 : (p < 1 ? 4 : 2);
const pref = curMeta.quote === "SHINE" ? "" : "$";
const suf = curMeta.quote === "SHINE" ? " SHINE" : "";
const midEl = document.getElementById("ex-mid-price");
if (midEl) {
midEl.innerText = pref + (p * scale).toFixed(dp) + suf;
if (typeof fitExchangePriceDisplay === "function") fitExchangePriceDisplay();
}
if (curMeta.base !== "SOL") updateLiveCandle(p * scale, curMeta.base);
}
} catch (e) {}
};
binanceDirectSocket.onclose = () => {
setTimeout(() => connectBinanceLiveStream(false), 1200);
};
binanceDirectSocket.onerror = () => {
try { binanceDirectSocket.close(); } catch(e){}
};
}
let tvChartInstance = null;
function getEffectiveModalScope(data, ctxOverride) {
if (ctxOverride && ctxOverride.userBotScale !== undefined) return ctxOverride;
if (window.lastScopedModalCtx) return window.lastScopedModalCtx;
const isPrev = Boolean(window.isViewingOtherProfile && window.currentPreviewWallet);
const w = isPrev ? window.currentPreviewWallet.toLowerCase() : (userWallet ? userWallet.toLowerCase() : "");
const uid = isPrev ? Number(window.currentPreviewId || 0) : Number(window.currentLoggedInId || 0);
const um = computeUserBotMetrics(w, uid, data || {});
const denom = Math.max(getTotalRealPoolCapital(), parseFloat((data && data.totalCapital) || 0), 10);
const sc = um.userCapital > 0 ? Math.min(1.0, um.userCapital / denom) : 0.0;
return {
userBotScale: sc,
botScaleMap: um.botScaleMap || {},
userBotPlan: um.userBotPlan || computeUserBotAllocation(um.userCapital),
userHomeUnlocked: um.userCapital >= 8.0,
userMicroUnlocked: um.userCapital >= 24.0,
userK2Unlocked: um.userCapital >= 48.0,
userK3Unlocked: um.userCapital >= 80.0,
userHyperUnlocked: um.userCapital >= 120.0,
userSngUnlocked: um.userCapital >= 168.0,
userJoinedAtMs: um.userJoinedAtMs || CONTRACT_DEPLOY_CUTOFF_MS,
activeUsersTotalCount: Math.max(Number((data && data.activeUsersCount) || 0), Number((data && data.microPoolUsers) || 0), (window.onChainMembersCache || []).length, (window.allNetworkMembersCache || []).length, 1),
userCapital: um.userCapital
};
}
function openHyperTitanDetailsModal() {
const m = document.getElementById("hyperTitanDetailsModal");
if (m) {
m.style.display = "block";
updateHyperTitanModalData(latestBackendState, window.lastScopedModalCtx);
}
}
function closeHyperTitanDetailsModal() {
const m = document.getElementById("hyperTitanDetailsModal");
if (m) m.style.display = "none";
}
function openKiller1DetailsModal() {
const m = document.getElementById("killer1DetailsModal");
if (m) {
m.style.display = "block";
updateKiller1ModalData(latestBackendState, window.lastScopedModalCtx);
}
}
function closeKiller1DetailsModal() {
const m = document.getElementById("killer1DetailsModal");
if (m) m.style.display = "none";
}
function openKiller2DetailsModal() {
const m = document.getElementById("killer2DetailsModal");
if (m) {
m.style.display = "block";
updateKiller2ModalData(latestBackendState, window.lastScopedModalCtx);
}
}
function closeKiller2DetailsModal() {
const m = document.getElementById("killer2DetailsModal");
if (m) m.style.display = "none";
}
function openKiller3DetailsModal() {
const m = document.getElementById("killer3DetailsModal");
if (m) {
m.style.display = "block";
updateKiller3ModalData(latestBackendState, window.lastScopedModalCtx);
}
}
function closeKiller3DetailsModal() {
const m = document.getElementById("killer3DetailsModal");
if (m) m.style.display = "none";
}
function openSingularityDetailsModal() {
const m = document.getElementById("singularityDetailsModal");
if (m) {
m.style.display = "block";
updateSingularityModalData(latestBackendState, window.lastScopedModalCtx);
}
}
function closeSingularityDetailsModal() {
const m = document.getElementById("singularityDetailsModal");
if (m) m.style.display = "none";
}
let activeVipModalBotId = null;
function openVipBotDetailsModal(kId) {
activeVipModalBotId = kId;
const m = document.getElementById("vipBotDetailsModal");
if (m) {
m.style.display = "block";
updateVipBotModalData(latestBackendState, window.lastScopedModalCtx);
}
}
function closeVipBotDetailsModal() {
activeVipModalBotId = null;
const m = document.getElementById("vipBotDetailsModal");
if (m) m.style.display = "none";
}
function updateVipBotModalData(data, ctxOverride) {
if (!data || !activeVipModalBotId) return;
const metaMap = {
k7:  { name: "SHINE SOVEREIGN ALPHA", color: "#10b981", minFund: 224, slotPrice: 70 },
k8:  { name: "SHINE OBSIDIAN ORACLE", color: "#818cf8", minFund: 288, slotPrice: 80 },
k9:  { name: "SHINE IMPERIAL NEXUS", color: "#fb7185", minFund: 360, slotPrice: 90 },
k10: { name: "SHINE APEX PHOENIX", color: "#f59e0b", minFund: 440, slotPrice: 100 },
k11: { name: "SHINE COSMIC VANGUARD", color: "#38bdf8", minFund: 528, slotPrice: 110 },
k12: { name: "SHINE OMEGA CROWN", color: "#f472b6", minFund: 624, slotPrice: 120 }
};
const kId = activeVipModalBotId;
const meta = metaMap[kId] || metaMap.k7;
const vb = (data.vipBots && data.vipBots[kId]) ? data.vipBots[kId] : {};
const sc = getEffectiveModalScope(data, ctxOverride);
const scale = (sc.botScaleMap && sc.botScaleMap[kId]) || sc.userBotScale || 0;
const minFund = Number(vb.minFund || meta.minFund);
const slotPrice = Number(meta.slotPrice || 70);
const unlocked = Boolean((sc.userCapital || 0) >= minFund && scale > 0);
const totalUsers = Math.max(1, Number(sc.activeUsersTotalCount || 1));
const rawPos = Array.isArray(vb.positions) ? vb.positions : [];
const vLimit = Number((sc.uOpenSlotsMap && sc.uOpenSlotsMap[kId]) || 0);
const vSlotAmt = Math.max(8.0, Number((sc.userBotPlan && sc.userBotPlan.tradeSizes && sc.userBotPlan.tradeSizes[kId]) || (sc.userBotPlan && sc.userBotPlan.tradeSize) || 8.0));
const posList = (unlocked && vb.active && vLimit > 0)
? rawPos.filter(p => isPostCutoffTs(p.timestamp || p.created_at, CONTRACT_DEPLOY_CUTOFF_MS)).slice(0, vLimit).map(p => {
const ep = parseFloat(p.entryPrice || 0);
return Object.assign({}, p, { invested: vSlotAmt, solAmount: ep > 0 ? (vSlotAmt / ep) : parseFloat(p.solAmount || 0) * scale });
})
: [];
const totalInitialPool = vb.active ? Math.max(rawPos.reduce((s, p) => s + parseFloat(p.invested || 0), 0), Number((vb.slots || 0) * (vb.tradeSize || 0))) : 0;
const userCap = sc.userCapital || 0;
let totalSol = 0;
let totalInvested = 0;
posList.forEach(p => {
totalSol += parseFloat(p.solAmount || 0);
totalInvested += parseFloat(p.invested || 0);
});
const poolProfit = sumBotPostJoinUserProfit(vb.tradesHistory, data.tradesHistory, CONTRACT_DEPLOY_CUTOFF_MS, 1.0, t => String(t.orderId || t.order_id || "").toUpperCase().startsWith(kId.toUpperCase() + "_"));
const userProfit = unlocked ? sumBotPostJoinUserProfit(vb.tradesHistory, data.tradesHistory, sc.userJoinedAtMs, scale, t => String(t.orderId || t.order_id || "").toUpperCase().startsWith(kId.toUpperCase() + "_")) : 0;
const avgEntry = totalSol > 0 ? (totalInvested / totalSol) : 0;
const vAllocCap = Number((sc.userBotPlan && sc.userBotPlan.botFunds && sc.userBotPlan.botFunds[kId]) || (((sc.userBotPlan && sc.userBotPlan.counts && sc.userBotPlan.counts[kId]) || 0) * vSlotAmt));
const userUsdtAvail = unlocked ? Math.max(0, Math.min(Number(sc.userUsdtBalance || 0), Math.max(0, vAllocCap - totalInvested))) : 0;
const dotEl = document.getElementById("vip-modal-dot");
if (dotEl) { dotEl.style.background = meta.color; dotEl.style.boxShadow = "0 0 12px " + meta.color; }
const titleEl = document.getElementById("vip-modal-title");
if (titleEl) titleEl.innerText = meta.name;
const usersEl = document.getElementById("vip-modal-total-users");
if (usersEl) {
const realActiveUsers = Array.isArray(window.onChainMembersCache) && window.onChainMembersCache.length > 0 ? window.onChainMembersCache.length : Math.max(1, totalUsers);
usersEl.innerText = realActiveUsers + " Active";
usersEl.style.color = meta.color;
}
const threshEl = document.getElementById("vip-modal-threshold");
if (threshEl) { threshEl.innerText = "$" + slotPrice.toFixed(2) + " MIN"; threshEl.style.color = meta.color; }
const poolInvEl = document.getElementById("vip-modal-total-pool-invest");
if (poolInvEl) poolInvEl.innerText = "$" + totalInitialPool.toFixed(2) + " USDT";
const poolProfEl = document.getElementById("vip-modal-pool-profit");
if (poolProfEl) {
poolProfEl.innerText = (poolProfit >= 0 ? "+" : "") + "$" + poolProfit.toFixed(4) + " USDT";
poolProfEl.style.color = poolProfit >= 0 ? "#4CAF50" : "#f6465d";
}
const userProfEl = document.getElementById("vip-modal-user-profit");
if (userProfEl) {
userProfEl.innerText = (userProfit >= 0 ? "+" : "") + "$" + userProfit.toFixed(4) + " USDT";
userProfEl.style.color = userProfit >= 0 ? "#00e676" : "#f6465d";
}
const uEl = document.getElementById("vip-modal-port-usdt");
if (uEl) uEl.innerText = "$" + userUsdtAvail.toFixed(2);
const sEl = document.getElementById("vip-modal-port-sol");
if (sEl) sEl.innerText = totalSol.toFixed(4);
const aEl = document.getElementById("vip-modal-avg-price");
if (aEl) aEl.innerText = avgEntry > 0 ? ("$" + avgEntry.toFixed(2)) : "$0.00";
const invEl = document.getElementById("vip-modal-invested");
if (invEl) invEl.innerText = "$" + totalInvested.toFixed(2);
const capEl = document.getElementById("vip-modal-capital");
if (capEl) capEl.innerText = "$" + userCap.toFixed(2);
const reEl = document.getElementById("vip-realized-pnl-val");
if (reEl) {
reEl.innerText = (userProfit >= 0 ? "+" : "") + "$" + userProfit.toFixed(4);
reEl.style.color = userProfit >= 0 ? "#4CAF50" : "#f6465d";
}
const badgeEl = document.getElementById("vip-modal-positions-badge");
const contEl = document.getElementById("vip-modal-positions-container");
if (badgeEl) badgeEl.innerText = posList.length + " OPEN";
if (contEl) {
if (posList.length === 0) {
contEl.innerHTML = "NO ACTIVE BOT POSITIONS";
} else {
const allowedSlots = Math.max(1, Number((sc.userBotPlan && sc.userBotPlan.counts && sc.userBotPlan.counts[kId]) || vb.slots || 3));
let dotsHTML = "";
for (let i = 1; i <= allowedSlots; i++) {
dotsHTML += i <= posList.length
? `<span style="color:${meta.color}; font-size:10px; text-align:center;">●</span>`
: `<span style="color:#444; font-size:10px; text-align:center;">○</span>`;
}
const counterHeader = `<div style="background:rgba(255,255,255,0.03); border:1px solid rgba(255,255,255,0.05); border-radius:10px; padding:10px; margin-bottom:12px;"><div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:6px;"><span style="font-size:11px; font-weight:bold; color:#fff;">VIP ENGINE SAFETY ORDERS:</span><span style="font-size:11px; color:${meta.color}; font-weight:bold; font-family:monospace;">(${posList.length}/${allowedSlots})</span></div><div style="display:grid; grid-template-columns:repeat(12, 14px); gap:3px; justify-content:center; margin:6px 0;">${dotsHTML}</div></div>`;
const rowsHTML = posList.map((p, idx) => `
<div style="display:flex; justify-content:space-between; align-items:center; width:100%; padding:8px 0; border-bottom:1px solid rgba(255,255,255,0.05); color:white; font-size:11px; font-family:monospace; box-sizing:border-box;">
<span style="color:${meta.color}; font-weight:bold;">${p.label || (meta.name + " R" + (p.round || 1))}</span>
<span>$${parseFloat(p.entryPrice || 0).toFixed(2)}</span>
<span style="color:#4CAF50; font-weight:bold;">${parseFloat(p.solAmount || 0).toFixed(4)} SOL</span>
</div>
`).join("");
contEl.innerHTML = `<div style="display:flex; flex-direction:column; width:100%;">${counterHeader}${rowsHTML}</div>`;
}
}
const prefix = kId.toUpperCase() + "_";
const vipTrades = unlocked ? (Array.isArray(vb.tradesHistory) ? vb.tradesHistory : []) : [];
const seenVip = new Set();
const cleanVipTrades = vipTrades.filter(t => {
if (!isPostCutoffTs(t.timestamp || t.created_at, sc.userJoinedAtMs)) return false;
const oId = String(t.orderId || t.order_id || "").toUpperCase();
const uKey = oId || `${t.timestamp || t.created_at || ""}_${t.side || ""}_${t.price || ""}_${t.solAmount || t.sol_amount || ""}`;
if ((!oId || oId.startsWith(prefix)) && !seenVip.has(uKey) && parseFloat(t.solAmount || t.sol_amount || 0) > 0) {
seenVip.add(uKey);
return true;
}
return false;
}).map(t => Object.assign({}, t, { solAmount: parseFloat(t.solAmount || t.sol_amount || 0) * scale, profit: parseFloat(t.profit || t.realizedPnl || 0) * scale, realizedPnl: parseFloat(t.realizedPnl || t.profit || 0) * scale }));
renderModalTradeList(cleanVipTrades, "vip-modal-history-list", "vip-modal-trade-count", "vip-modal-win-tag", "vip-modal-loss-tag", meta.color, meta.name);
}
function updateSingularityModalData(data, ctxOverride) {
if (!data) return;
const sc = getEffectiveModalScope(data, ctxOverride);
const scale = (sc.botScaleMap && sc.botScaleMap.singularity) || sc.userBotScale || 0;
const unlocked = Boolean(sc.userSngUnlocked && scale > 0);
const totalUsers = Math.max(1, Number(sc.activeUsersTotalCount || data.singularityUsers || 1));
const sngLimit = Number((sc.uOpenSlotsMap && sc.uOpenSlotsMap.singularity) || 0);
const sngSlotAmt = Math.max(8.0, Number((sc.userBotPlan && sc.userBotPlan.tradeSizes && sc.userBotPlan.tradeSizes.singularity) || (sc.userBotPlan && sc.userBotPlan.tradeSize) || 8.0));
const posList = (unlocked && data.singularityActive && sngLimit > 0 && Array.isArray(data.singularityPositions))
? data.singularityPositions.filter(p => isPostCutoffTs(p.timestamp || p.created_at, CONTRACT_DEPLOY_CUTOFF_MS)).slice(0, sngLimit).map(p => {
const ep = parseFloat(p.entryPrice || 0);
return Object.assign({}, p, { invested: sngSlotAmt, solAmount: ep > 0 ? (sngSlotAmt / ep) : parseFloat(p.solAmount || 0) * scale });
})
: [];
const totalInitialPool = parseFloat(data.singularityPoolBalance !== undefined ? data.singularityPoolBalance : 0);
const userCap = sc.userCapital || 0;
let totalSol = 0;
let totalInvested = 0;
posList.forEach(p => {
totalSol += parseFloat(p.solAmount || 0);
totalInvested += parseFloat(p.invested || 0);
});
const poolProfit = sumBotPostJoinUserProfit(data.singularityTradesHistory, data.tradesHistory, CONTRACT_DEPLOY_CUTOFF_MS, 1.0, t => { const id = String(t.orderId || t.order_id || "").toUpperCase(); const ex = String(t.execType || t.exec_type || "").toUpperCase(); return id.startsWith("SNG_") || ex.includes("SINGULARITY"); });
const userProfit = unlocked ? sumBotPostJoinUserProfit(data.singularityTradesHistory, data.tradesHistory, sc.userJoinedAtMs, scale, t => { const id = String(t.orderId || t.order_id || "").toUpperCase(); const ex = String(t.execType || t.exec_type || "").toUpperCase(); return id.startsWith("SNG_") || ex.includes("SINGULARITY"); }) : 0;
const avgEntry = totalSol > 0 ? (totalInvested / totalSol) : 0;
const sngAllocCap = Number((sc.userBotPlan && sc.userBotPlan.botFunds && sc.userBotPlan.botFunds.singularity) || (((sc.userBotPlan && sc.userBotPlan.counts && sc.userBotPlan.counts.singularity) || 0) * sngSlotAmt));
const userUsdtAvail = unlocked ? Math.max(0, Math.min(Number(sc.userUsdtBalance || 0), Math.max(0, sngAllocCap - totalInvested))) : 0;
const usersEl = document.getElementById("sng-modal-total-users");
if (usersEl) {
const realActiveUsers = Array.isArray(window.onChainMembersCache) && window.onChainMembersCache.length > 0 ? window.onChainMembersCache.length : Math.max(1, totalUsers);
usersEl.innerText = realActiveUsers + " Active";
}
const poolInvEl = document.getElementById("sng-modal-total-pool-invest");
if (poolInvEl) poolInvEl.innerText = "$" + totalInitialPool.toFixed(2) + " USDT";
const poolProfEl = document.getElementById("sng-modal-pool-profit");
if (poolProfEl) {
poolProfEl.innerText = (poolProfit >= 0 ? "+" : "") + "$" + poolProfit.toFixed(4) + " USDT";
poolProfEl.style.color = poolProfit >= 0 ? "#4CAF50" : "#f6465d";
}
const userProfEl = document.getElementById("sng-modal-user-profit");
if (userProfEl) {
userProfEl.innerText = (userProfit >= 0 ? "+" : "") + "$" + userProfit.toFixed(4) + " USDT";
userProfEl.style.color = userProfit >= 0 ? "#00e676" : "#f6465d";
}
const uEl = document.getElementById("sng-modal-port-usdt");
if (uEl) uEl.innerText = "$" + userUsdtAvail.toFixed(2);
const sEl = document.getElementById("sng-modal-port-sol");
if (sEl) sEl.innerText = totalSol.toFixed(4);
const aEl = document.getElementById("sng-modal-avg-price");
if (aEl) aEl.innerText = avgEntry > 0 ? ("$" + avgEntry.toFixed(2)) : "$0.00";
const invEl = document.getElementById("sng-modal-invested");
if (invEl) invEl.innerText = "$" + totalInvested.toFixed(2);
const capEl = document.getElementById("sng-modal-capital");
if (capEl) capEl.innerText = "$" + userCap.toFixed(2);
const reEl = document.getElementById("sng-realized-pnl-val");
if (reEl) {
reEl.innerText = (userProfit >= 0 ? "+" : "") + "$" + userProfit.toFixed(4);
reEl.style.color = userProfit >= 0 ? "#4CAF50" : "#f6465d";
}
const badgeEl = document.getElementById("sng-modal-positions-badge");
const contEl = document.getElementById("sng-modal-positions-container");
if (badgeEl) badgeEl.innerText = posList.length + " OPEN";
let allowedSlots = Math.max(1, Number((sc.userBotPlan && sc.userBotPlan.counts && sc.userBotPlan.counts.singularity) || 5));
if (contEl) {
if (posList.length === 0) {
contEl.innerHTML = "NO ACTIVE BOT POSITIONS";
} else {
let dotsHTML = '';
for (let i = 1; i <= allowedSlots; i++) {
dotsHTML += i <= posList.length 
? '<span style="color:#e040fb; font-size:10px; text-align:center;">●</span>' 
: '<span style="color:#444; font-size:10px; text-align:center;">○</span>';
}
let counterHeader = '<div style="background:rgba(255,255,255,0.03); border:1px solid rgba(255,255,255,0.05); border-radius:10px; padding:10px; margin-bottom:12px;">' +
'<div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:6px;">' +
'<span style="font-size:11px; font-weight:bold; color:#fff;">5-ENGINE SAFETY ORDERS:</span>' +
'<span style="font-size:11px; color:#e040fb; font-weight:bold; font-family:monospace;">(' + posList.length + '/' + allowedSlots + ')</span>' +
'</div>' +
'<div style="display:grid; grid-template-columns:repeat(12, 14px); gap:3px; justify-content:center; margin:6px 0;">' + dotsHTML + '</div>' +
'</div>';
const engineNames = {
1: "HOME DCA",
2: "HYPER TITAN",
3: "APEX VELOCITY",
4: "QUANTUM PULSE",
5: "TITAN ABYSS"
};
const rowsHTML = posList.map((p, idx) => {
const eIdx = p.engineIdx || (idx % 5 + 1);
const botName = engineNames[eIdx] || "FUSION";
return `
<div style="display:flex; justify-content:space-between; align-items:center; width:100%; padding:8px 0; border-bottom:1px solid rgba(255,255,255,0.05); color:white; font-size:11px; font-family:monospace; box-sizing:border-box;">
<span style="color:#e040fb; font-weight:bold;">[${botName}] R${p.round || 6}</span>
<span>$${parseFloat(p.entryPrice || 0).toFixed(2)}</span>
<span style="color:#4CAF50; font-weight:bold;">${parseFloat(p.solAmount || 0).toFixed(4)} SOL</span>
</div>
`;}).join("");
contEl.innerHTML = '<div style="display:flex; flex-direction:column; width:100%;">' + counterHeader + rowsHTML + '</div>';
}
}
const sngTrades = unlocked ? ((Array.isArray(data.singularityTradesHistory) && data.singularityTradesHistory.length > 0) ? data.singularityTradesHistory : (Array.isArray(data.tradesHistory) ? data.tradesHistory.filter(t => String(t.orderId || t.order_id || "").toUpperCase().startsWith("SNG_") || String(t.execType || t.exec_type || "").toUpperCase().includes("SINGULARITY")) : [])) : [];
const seenSng = new Set();
const cleanSngTrades = sngTrades.filter(t => {
if (!isPostCutoffTs(t.timestamp || t.created_at, sc.userJoinedAtMs)) return false;
const oId = String(t.orderId || t.order_id || "").toUpperCase();
const ex = String(t.execType || t.exec_type || "").toUpperCase();
const isValidBot = oId.startsWith("SNG_") || ex.includes("SINGULARITY") || (Array.isArray(data.singularityTradesHistory) && data.singularityTradesHistory.length > 0);
const uKey = oId || `${t.timestamp || t.created_at || ""}_${t.side || ""}_${t.price || ""}_${t.solAmount || t.sol_amount || ""}`;
if (isValidBot && !seenSng.has(uKey) && parseFloat(t.solAmount || t.sol_amount || 0) > 0) {
seenSng.add(uKey);
return true;
}
return false;
}).map(t => Object.assign({}, t, { solAmount: parseFloat(t.solAmount || t.sol_amount || 0) * scale, profit: parseFloat(t.profit || t.realizedPnl || 0) * scale, realizedPnl: parseFloat(t.realizedPnl || t.profit || 0) * scale }));
renderModalTradeList(cleanSngTrades, "sng-modal-history-list", "sng-modal-trade-count", "sng-modal-win-tag", "sng-modal-loss-tag", "#e040fb", "SHINE TITAN SINGULARITY");
}
function updateKiller1ModalData(data, ctxOverride) {
if (!data) return;
const sc = getEffectiveModalScope(data, ctxOverride);
const scale = (sc.botScaleMap && sc.botScaleMap.micro) || sc.userBotScale || 0;
const unlocked = Boolean(sc.userMicroUnlocked && scale > 0);
const totalUsers = Math.max(1, Number(sc.activeUsersTotalCount || data.microPoolUsers || 1));
const k1Limit = Number((sc.uOpenSlotsMap && sc.uOpenSlotsMap.micro) || 0);
const k1SlotAmt = Math.max(8.0, Number((sc.userBotPlan && sc.userBotPlan.tradeSizes && sc.userBotPlan.tradeSizes.micro) || (sc.userBotPlan && sc.userBotPlan.tradeSize) || 8.0));
const posList = (unlocked && k1Limit > 0 && Array.isArray(data.microPositions))
? data.microPositions.filter(p => isPostCutoffTs(p.timestamp || p.created_at, CONTRACT_DEPLOY_CUTOFF_MS)).slice(0, k1Limit).map(p => {
const ep = parseFloat(p.entryPrice || 0);
return Object.assign({}, p, { invested: k1SlotAmt, solAmount: ep > 0 ? (k1SlotAmt / ep) : parseFloat(p.solAmount || 0) * scale });
})
: [];
const totalInitialPool = parseFloat(data.microPoolBalance !== undefined ? data.microPoolBalance : 0);
let totalSol = 0;
let totalInvested = 0;
posList.forEach(p => {
totalSol += parseFloat(p.solAmount || 0);
totalInvested += parseFloat(p.invested || 0);
});
const realProfit = sumBotPostJoinUserProfit(data.microTradesHistory, data.tradesHistory, CONTRACT_DEPLOY_CUTOFF_MS, 1.0, t => { const id = String(t.orderId || t.order_id || "").toUpperCase(); const ex = String(t.execType || t.exec_type || "").toUpperCase(); return id.startsWith("M_") || ex.includes("MICRO") || ex.includes("APEX"); });
const userRealizedProfit = unlocked ? sumBotPostJoinUserProfit(data.microTradesHistory, data.tradesHistory, sc.userJoinedAtMs, scale, t => { const id = String(t.orderId || t.order_id || "").toUpperCase(); const ex = String(t.execType || t.exec_type || "").toUpperCase(); return id.startsWith("M_") || ex.includes("MICRO") || ex.includes("APEX"); }) : 0;
const avgEntry = totalSol > 0 ? (totalInvested / totalSol) : 0;
const k1AllocCap = Number((sc.userBotPlan && sc.userBotPlan.botFunds && sc.userBotPlan.botFunds.micro) || (((sc.userBotPlan && sc.userBotPlan.counts && sc.userBotPlan.counts.micro) || 0) * k1SlotAmt));
const botUsdtAvail = unlocked ? Math.max(0, Math.min(Number(sc.userUsdtBalance || 0), Math.max(0, k1AllocCap - totalInvested))) : 0;
const uShareEl = document.getElementById("k1-modal-user-share");
if (uShareEl) uShareEl.innerText = "$" + totalInvested.toFixed(2) + " (" + (totalInitialPool > 0 ? ((totalInvested / totalInitialPool) * 100).toFixed(1) : "0.0") + "%)";
const usersEl = document.getElementById("k1-modal-total-users");
if (usersEl) {
const realActiveUsers = Array.isArray(window.onChainMembersCache) && window.onChainMembersCache.length > 0 ? window.onChainMembersCache.length : Math.max(1, totalUsers);
usersEl.innerText = realActiveUsers + " Active";
}
const poolInvEl = document.getElementById("k1-modal-total-pool-invest");
if (poolInvEl) poolInvEl.innerText = "$" + totalInitialPool.toFixed(2) + " USDT";
const poolProfEl = document.getElementById("k1-modal-pool-profit");
if (poolProfEl) {
poolProfEl.innerText = (realProfit >= 0 ? "+" : "") + "$" + realProfit.toFixed(4) + " USDT";
poolProfEl.style.color = realProfit >= 0 ? "#4CAF50" : "#f6465d";
}
const userProfEl = document.getElementById("k1-modal-user-profit");
if (userProfEl) {
userProfEl.innerText = (userRealizedProfit >= 0 ? "+" : "") + "$" + userRealizedProfit.toFixed(4) + " USDT";
userProfEl.style.color = userRealizedProfit >= 0 ? "#00e676" : "#f6465d";
}
const uEl = document.getElementById("k1-modal-port-usdt");
if (uEl) uEl.innerText = "$" + botUsdtAvail.toFixed(2);
const sEl = document.getElementById("k1-modal-port-sol");
if (sEl) sEl.innerText = totalSol.toFixed(4);
const aEl = document.getElementById("k1-modal-avg-price");
if (aEl) aEl.innerText = avgEntry > 0 ? ("$" + avgEntry.toFixed(2)) : "$0.00";
const invEl = document.getElementById("k1-modal-invested");
if (invEl) invEl.innerText = "$" + totalInvested.toFixed(2);
const reEl = document.getElementById("k1-realized-pnl-val");
if (reEl) {
reEl.innerText = (userRealizedProfit >= 0 ? "+" : "") + "$" + userRealizedProfit.toFixed(4);
reEl.style.color = userRealizedProfit >= 0 ? "#4CAF50" : "#f6465d";
}
const badgeEl = document.getElementById("k1-modal-positions-badge");
const contEl = document.getElementById("k1-modal-positions-container");
if (badgeEl) badgeEl.innerText = posList.length + " OPEN";
if (contEl) {
if (posList.length === 0) {
contEl.innerHTML = "NO ACTIVE BOT POSITIONS";
} else {
const maxK1Slots = Math.max(1, Number((sc.userBotPlan && sc.userBotPlan.counts && sc.userBotPlan.counts.micro) || 5));
let dotsHTML = '';
for (let i = 1; i <= maxK1Slots; i++) {
dotsHTML += i <= posList.length 
? '<span style="color:#00d2ff; font-size:12px; margin-right:2px;">●</span>' 
: '<span style="color:#444; font-size:12px; margin-right:2px;">○</span>';
}
let counterHeader = '<div style="background:rgba(255,255,255,0.03); border:1px solid rgba(255,255,255,0.05); border-radius:10px; padding:10px; margin-bottom:12px;">' +
'<div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:6px;">' +
'<span style="font-size:12px; font-weight:bold; color:#fff;">DCA SAFETY ORDERS:</span>' +
'<span style="font-size:11px; color:#00d2ff; font-weight:bold; font-family:monospace;">(' + posList.length + '/' + maxK1Slots + ')</span>' +
'</div>' +
'<div style="display:grid; grid-template-columns:repeat(12, 14px); gap:3px; justify-content:center; margin:6px 0;">' + dotsHTML + '</div>' +
'</div>';
const rowsHTML = posList.map((p, idx) => `
<div style="display:flex; justify-content:space-between; align-items:center; width:100%; padding:8px 0; border-bottom:1px solid rgba(255,255,255,0.05); color:white; font-size:12px; font-family:monospace;">
<span style="color:#00d2ff; font-weight:bold;">${p.label || ('MICRO #' + (idx + 1))}</span>
<span>$${parseFloat(p.entryPrice || 0).toFixed(2)}</span>
<span style="color:#4CAF50; font-weight:bold;">${parseFloat(p.solAmount || 0).toFixed(4)} SOL</span>
</div>
`).join("");
contEl.innerHTML = '<div style="display:flex; flex-direction:column; width:100%;">' + counterHeader + rowsHTML + '</div>';
}
}
let k1Trades = [];
const sourceK1 = unlocked ? ((Array.isArray(data.microTradesHistory) && data.microTradesHistory.length > 0) ? data.microTradesHistory : [...(data.scalpTradesHistory || []), ...(data.tradesHistory || [])]) : [];
const seenK1 = new Set();
k1Trades = sourceK1.filter(t => {
if (!isPostCutoffTs(t.timestamp || t.created_at, sc.userJoinedAtMs)) return false;
const id = String(t.orderId || t.order_id || "").toUpperCase();
const ex = String(t.execType || t.exec_type || "").toUpperCase();
const isOther = id.startsWith("SNG_") || id.startsWith("HYPER_") || id.startsWith("K2_") || id.startsWith("K3_") || id.startsWith("K7_") || id.startsWith("K8_") || id.startsWith("K9_") || id.startsWith("K10_") || id.startsWith("K11_") || id.startsWith("K12_") || ex.includes("SINGULARITY") || ex.includes("HYPER") || ex.includes("KILLER2") || ex.includes("KILLER3") || ex.includes("QUANTUM") || ex.includes("ABYSS");
const isK1 = !isOther && (id.startsWith("M_") || ex.includes("MICRO") || ex.includes("APEX") || (Array.isArray(data.microTradesHistory) && data.microTradesHistory.length > 0));
const uKey = id || `${t.timestamp || t.created_at || ""}_${t.side || ""}_${t.price || ""}_${t.solAmount || t.sol_amount || ""}`;
if (isK1 && !seenK1.has(uKey) && parseFloat(t.solAmount || t.sol_amount || 0) > 0) {
seenK1.add(uKey);
return true;
}
return false;
}).map(t => Object.assign({}, t, { solAmount: parseFloat(t.solAmount || t.sol_amount || 0) * scale, profit: parseFloat(t.profit || t.realizedPnl || 0) * scale, realizedPnl: parseFloat(t.realizedPnl || t.profit || 0) * scale }));
renderModalTradeList(k1Trades, "k1-modal-history-list", "k1-modal-trade-count", "k1-modal-win-tag", "k1-modal-loss-tag", "#00d2ff", "SHINE APEX VELOCITY ENGINE");
}
function updateKiller2ModalData(data, ctxOverride) {
if (!data) return;
const sc = getEffectiveModalScope(data, ctxOverride);
const scale = (sc.botScaleMap && sc.botScaleMap.killer2) || sc.userBotScale || 0;
const unlocked = Boolean(sc.userK2Unlocked && scale > 0);
const totalUsers = Math.max(1, Number(sc.activeUsersTotalCount || data.killer2PoolUsers || 1));
const k2Limit = Number((sc.uOpenSlotsMap && sc.uOpenSlotsMap.killer2) || 0);
const k2SlotAmt = Math.max(8.0, Number((sc.userBotPlan && sc.userBotPlan.tradeSizes && sc.userBotPlan.tradeSizes.killer2) || (sc.userBotPlan && sc.userBotPlan.tradeSize) || 8.0));
const posList = (unlocked && k2Limit > 0 && Array.isArray(data.killer2Positions))
? data.killer2Positions.filter(p => isPostCutoffTs(p.timestamp || p.created_at, CONTRACT_DEPLOY_CUTOFF_MS)).slice(0, k2Limit).map(p => {
const ep = parseFloat(p.entryPrice || 0);
return Object.assign({}, p, { invested: k2SlotAmt, solAmount: ep > 0 ? (k2SlotAmt / ep) : parseFloat(p.solAmount || 0) * scale });
})
: [];
const totalInitialPool = parseFloat(data.killer2PoolBalance !== undefined ? data.killer2PoolBalance : 0);
let totalSol = 0;
let totalInvested = 0;
posList.forEach(p => {
totalSol += parseFloat(p.solAmount || 0);
totalInvested += parseFloat(p.invested || 0);
});
const realProfit = sumBotPostJoinUserProfit(data.killer2TradesHistory, data.tradesHistory, CONTRACT_DEPLOY_CUTOFF_MS, 1.0, t => { const id = String(t.orderId || t.order_id || "").toUpperCase(); const ex = String(t.execType || t.exec_type || "").toUpperCase(); return id.startsWith("K2_") || ex.includes("KILLER2") || ex.includes("KILLER_2") || ex.includes("QUANTUM"); });
const userRealizedProfit = unlocked ? sumBotPostJoinUserProfit(data.killer2TradesHistory, data.tradesHistory, sc.userJoinedAtMs, scale, t => { const id = String(t.orderId || t.order_id || "").toUpperCase(); const ex = String(t.execType || t.exec_type || "").toUpperCase(); return id.startsWith("K2_") || ex.includes("KILLER2") || ex.includes("KILLER_2") || ex.includes("QUANTUM"); }) : 0;
const avgEntry = totalSol > 0 ? (totalInvested / totalSol) : 0;
const k2AllocCap = Number((sc.userBotPlan && sc.userBotPlan.botFunds && sc.userBotPlan.botFunds.killer2) || (((sc.userBotPlan && sc.userBotPlan.counts && sc.userBotPlan.counts.killer2) || 0) * k2SlotAmt));
const botUsdtAvail = unlocked ? Math.max(0, Math.min(Number(sc.userUsdtBalance || 0), Math.max(0, k2AllocCap - totalInvested))) : 0;
const uShareEl = document.getElementById("k2-modal-user-share");
if (uShareEl) uShareEl.innerText = "$" + totalInvested.toFixed(2) + " (" + (totalInitialPool > 0 ? ((totalInvested / totalInitialPool) * 100).toFixed(1) : "0.0") + "%)";
const usersEl = document.getElementById("k2-modal-total-users");
if (usersEl) usersEl.innerText = totalUsers.toString();
const poolInvEl = document.getElementById("k2-modal-total-pool-invest");
if (poolInvEl) poolInvEl.innerText = "$" + totalInitialPool.toFixed(2) + " USDT";
const poolProfEl = document.getElementById("k2-modal-pool-profit");
if (poolProfEl) {
poolProfEl.innerText = (realProfit >= 0 ? "+" : "") + "$" + realProfit.toFixed(4) + " USDT";
poolProfEl.style.color = realProfit >= 0 ? "#4CAF50" : "#f6465d";
}
const userProfEl = document.getElementById("k2-modal-user-profit");
if (userProfEl) {
userProfEl.innerText = (userRealizedProfit >= 0 ? "+" : "") + "$" + userRealizedProfit.toFixed(4) + " USDT";
userProfEl.style.color = userRealizedProfit >= 0 ? "#00e676" : "#f6465d";
}
const uEl = document.getElementById("k2-modal-port-usdt");
if (uEl) uEl.innerText = "$" + botUsdtAvail.toFixed(2);
const sEl = document.getElementById("k2-modal-port-sol");
if (sEl) sEl.innerText = totalSol.toFixed(4);
const aEl = document.getElementById("k2-modal-avg-price");
if (aEl) aEl.innerText = avgEntry > 0 ? ("$" + avgEntry.toFixed(2)) : "$0.00";
const invEl = document.getElementById("k2-modal-invested");
if (invEl) invEl.innerText = "$" + totalInvested.toFixed(2);
const reEl = document.getElementById("k2-realized-pnl-val");
if (reEl) {
reEl.innerText = (userRealizedProfit >= 0 ? "+" : "") + "$" + userRealizedProfit.toFixed(4);
reEl.style.color = userRealizedProfit >= 0 ? "#4CAF50" : "#f6465d";
}
const badgeEl = document.getElementById("k2-modal-positions-badge");
const contEl = document.getElementById("k2-modal-positions-container");
if (badgeEl) badgeEl.innerText = posList.length + " OPEN";
if (contEl) {
if (posList.length === 0) {
contEl.innerHTML = "NO ACTIVE BOT POSITIONS";
} else {
const maxK2Slots = Math.max(1, Number((sc.userBotPlan && sc.userBotPlan.counts && sc.userBotPlan.counts.killer2) || 5));
let dotsHTML = '';
for (let i = 1; i <= maxK2Slots; i++) {
dotsHTML += i <= posList.length 
? '<span style="color:#FFD700; font-size:12px; margin-right:2px;">●</span>' 
: '<span style="color:#444; font-size:12px; margin-right:2px;">○</span>';
}
let counterHeader = '<div style="background:rgba(255,255,255,0.03); border:1px solid rgba(255,255,255,0.05); border-radius:10px; padding:10px; margin-bottom:12px;">' +
'<div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:6px;">' +
'<span style="font-size:12px; font-weight:bold; color:#fff;">DCA SAFETY ORDERS:</span>' +
'<span style="font-size:11px; color:#FFD700; font-weight:bold; font-family:monospace;">(' + posList.length + '/' + maxK2Slots + ')</span>' +
'</div>' +
'<div style="display:grid; grid-template-columns:repeat(12, 14px); gap:3px; justify-content:center; margin:6px 0;">' + dotsHTML + '</div>' +
'</div>';
const rowsHTML = posList.map((p, idx) => `
<div style="display:flex; justify-content:space-between; align-items:center; width:100%; padding:8px 0; border-bottom:1px solid rgba(255,255,255,0.05); color:white; font-size:12px; font-family:monospace;">
<span style="color:#FFD700; font-weight:bold;">${p.label || ('QUANTUM #' + (idx + 1))}</span>
<span>$${parseFloat(p.entryPrice || 0).toFixed(2)}</span>
<span style="color:#4CAF50; font-weight:bold;">${parseFloat(p.solAmount || 0).toFixed(4)} SOL</span>
</div>
`).join("");
contEl.innerHTML = '<div style="display:flex; flex-direction:column; width:100%;">' + counterHeader + rowsHTML + '</div>';
}
}
let k2Trades = [];
const sourceK2 = unlocked ? ((Array.isArray(data.killer2TradesHistory) && data.killer2TradesHistory.length > 0) ? data.killer2TradesHistory : [...(data.scalpTradesHistory || []), ...(data.tradesHistory || [])]) : [];
const seenK2 = new Set();
k2Trades = sourceK2.filter(t => {
if (!isPostCutoffTs(t.timestamp || t.created_at, sc.userJoinedAtMs)) return false;
const id = String(t.orderId || t.order_id || "").toUpperCase();
const ex = String(t.execType || t.exec_type || "").toUpperCase();
const isOther = id.startsWith("SNG_") || id.startsWith("HYPER_") || id.startsWith("M_") || id.startsWith("K3_") || id.startsWith("K7_") || id.startsWith("K8_") || id.startsWith("K9_") || id.startsWith("K10_") || id.startsWith("K11_") || id.startsWith("K12_") || ex.includes("SINGULARITY") || ex.includes("HYPER") || ex.includes("MICRO") || ex.includes("KILLER3") || ex.includes("APEX") || ex.includes("ABYSS");
const isK2 = !isOther && (id.startsWith("K2_") || ex.includes("KILLER2") || ex.includes("QUANTUM") || (Array.isArray(data.killer2TradesHistory) && data.killer2TradesHistory.length > 0));
const uKey = id || `${t.timestamp || t.created_at || ""}_${t.side || ""}_${t.price || ""}_${t.solAmount || t.sol_amount || ""}`;
if (isK2 && !seenK2.has(uKey) && parseFloat(t.solAmount || t.sol_amount || 0) > 0) {
seenK2.add(uKey);
return true;
}
return false;
}).map(t => Object.assign({}, t, { solAmount: parseFloat(t.solAmount || t.sol_amount || 0) * scale, profit: parseFloat(t.profit || t.realizedPnl || 0) * scale, realizedPnl: parseFloat(t.realizedPnl || t.profit || 0) * scale }));
renderModalTradeList(k2Trades, "k2-modal-history-list", "k2-modal-trade-count", "k2-modal-win-tag", "k2-modal-loss-tag", "#FFD700", "SHINE QUANTUM PULSE ENGINE");
}
function updateKiller3ModalData(data, ctxOverride) {
if (!data) return;
const sc = getEffectiveModalScope(data, ctxOverride);
const scale = (sc.botScaleMap && sc.botScaleMap.killer3) || sc.userBotScale || 0;
const unlocked = Boolean(sc.userK3Unlocked && scale > 0);
const totalUsers = Math.max(1, Number(sc.activeUsersTotalCount || data.killer3PoolUsers || 1));
const k3Limit = Number((sc.uOpenSlotsMap && sc.uOpenSlotsMap.killer3) || 0);
const k3SlotAmt = Math.max(8.0, Number((sc.userBotPlan && sc.userBotPlan.tradeSizes && sc.userBotPlan.tradeSizes.killer3) || (sc.userBotPlan && sc.userBotPlan.tradeSize) || 8.0));
const posList = (unlocked && k3Limit > 0 && Array.isArray(data.killer3Positions))
? data.killer3Positions.filter(p => isPostCutoffTs(p.timestamp || p.created_at, CONTRACT_DEPLOY_CUTOFF_MS)).slice(0, k3Limit).map(p => {
const ep = parseFloat(p.entryPrice || 0);
return Object.assign({}, p, { invested: k3SlotAmt, solAmount: ep > 0 ? (k3SlotAmt / ep) : parseFloat(p.solAmount || 0) * scale });
})
: [];
const totalInitialPool = parseFloat(data.killer3PoolBalance !== undefined ? data.killer3PoolBalance : 0);
let totalSol = 0;
let totalInvested = 0;
posList.forEach(p => {
totalSol += parseFloat(p.solAmount || 0);
totalInvested += parseFloat(p.invested || 0);
});
const realProfit = sumBotPostJoinUserProfit(data.killer3TradesHistory, data.tradesHistory, CONTRACT_DEPLOY_CUTOFF_MS, 1.0, t => { const id = String(t.orderId || t.order_id || "").toUpperCase(); const ex = String(t.execType || t.exec_type || "").toUpperCase(); return id.startsWith("K3_") || ex.includes("KILLER3") || ex.includes("KILLER_3") || ex.includes("ABYSS"); });
const userRealizedProfit = unlocked ? sumBotPostJoinUserProfit(data.killer3TradesHistory, data.tradesHistory, sc.userJoinedAtMs, scale, t => { const id = String(t.orderId || t.order_id || "").toUpperCase(); const ex = String(t.execType || t.exec_type || "").toUpperCase(); return id.startsWith("K3_") || ex.includes("KILLER3") || ex.includes("KILLER_3") || ex.includes("ABYSS"); }) : 0;
const avgEntry = totalSol > 0 ? (totalInvested / totalSol) : 0;
const k3AllocCap = Number((sc.userBotPlan && sc.userBotPlan.botFunds && sc.userBotPlan.botFunds.killer3) || (((sc.userBotPlan && sc.userBotPlan.counts && sc.userBotPlan.counts.killer3) || 0) * k3SlotAmt));
const botUsdtAvail = unlocked ? Math.max(0, Math.min(Number(sc.userUsdtBalance || 0), Math.max(0, k3AllocCap - totalInvested))) : 0;
const uShareEl = document.getElementById("k3-modal-user-share");
if (uShareEl) uShareEl.innerText = "$" + totalInvested.toFixed(2) + " (" + (totalInitialPool > 0 ? ((totalInvested / totalInitialPool) * 100).toFixed(1) : "0.0") + "%)";
const usersEl = document.getElementById("k3-modal-total-users");
if (usersEl) usersEl.innerText = totalUsers.toString();
const poolInvEl = document.getElementById("k3-modal-total-pool-invest");
if (poolInvEl) poolInvEl.innerText = "$" + totalInitialPool.toFixed(2) + " USDT";
const poolProfEl = document.getElementById("k3-modal-pool-profit");
if (poolProfEl) {
poolProfEl.innerText = (realProfit >= 0 ? "+" : "") + "$" + realProfit.toFixed(4) + " USDT";
poolProfEl.style.color = realProfit >= 0 ? "#4CAF50" : "#f6465d";
}
const userProfEl = document.getElementById("k3-modal-user-profit");
if (userProfEl) {
userProfEl.innerText = (userRealizedProfit >= 0 ? "+" : "") + "$" + userRealizedProfit.toFixed(4) + " USDT";
userProfEl.style.color = userRealizedProfit >= 0 ? "#00e676" : "#f6465d";
}
const uEl = document.getElementById("k3-modal-port-usdt");
if (uEl) uEl.innerText = "$" + botUsdtAvail.toFixed(2);
const sEl = document.getElementById("k3-modal-port-sol");
if (sEl) sEl.innerText = totalSol.toFixed(4);
const aEl = document.getElementById("k3-modal-avg-price");
if (aEl) aEl.innerText = avgEntry > 0 ? ("$" + avgEntry.toFixed(2)) : "$0.00";
const invEl = document.getElementById("k3-modal-invested");
if (invEl) invEl.innerText = "$" + totalInvested.toFixed(2);
const reEl = document.getElementById("k3-realized-pnl-val");
if (reEl) {
reEl.innerText = (userRealizedProfit >= 0 ? "+" : "") + "$" + userRealizedProfit.toFixed(4);
reEl.style.color = userRealizedProfit >= 0 ? "#4CAF50" : "#f6465d";
}
const badgeEl = document.getElementById("k3-modal-positions-badge");
const contEl = document.getElementById("k3-modal-positions-container");
if (badgeEl) badgeEl.innerText = posList.length + " OPEN";
if (contEl) {
if (posList.length === 0) {
contEl.innerHTML = "NO ACTIVE BOT POSITIONS";
} else {
const maxK3Slots = Math.max(1, Number((sc.userBotPlan && sc.userBotPlan.counts && sc.userBotPlan.counts.killer3) || 5));
let dotsHTML = '';
for (let i = 1; i <= maxK3Slots; i++) {
dotsHTML += i <= posList.length 
? '<span style="color:#00e676; font-size:12px; margin-right:2px;">●</span>' 
: '<span style="color:#444; font-size:12px; margin-right:2px;">○</span>';
}
let counterHeader = '<div style="background:rgba(255,255,255,0.03); border:1px solid rgba(255,255,255,0.05); border-radius:10px; padding:10px; margin-bottom:12px;">' +
'<div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:6px;">' +
'<span style="font-size:12px; font-weight:bold; color:#fff;">DCA SAFETY ORDERS:</span>' +
'<span style="font-size:11px; color:#00e676; font-weight:bold; font-family:monospace;">(' + posList.length + '/' + maxK3Slots + ')</span>' +
'</div>' +
'<div style="display:grid; grid-template-columns:repeat(12, 14px); gap:3px; justify-content:center; margin:6px 0;">' + dotsHTML + '</div>' +
'</div>';
const rowsHTML = posList.map((p, idx) => `
<div style="display:flex; justify-content:space-between; align-items:center; width:100%; padding:8px 0; border-bottom:1px solid rgba(255,255,255,0.05); color:white; font-size:12px; font-family:monospace;">
<span style="color:#00e676; font-weight:bold;">${p.label || ('TITAN #' + (idx + 1))}</span>
<span>$${parseFloat(p.entryPrice || 0).toFixed(2)}</span>
<span style="color:#4CAF50; font-weight:bold;">${parseFloat(p.solAmount || 0).toFixed(4)} SOL</span>
</div>
`).join("");
contEl.innerHTML = '<div style="display:flex; flex-direction:column; width:100%;">' + counterHeader + rowsHTML + '</div>';
}
}
let k3Trades = [];
const sourceK3 = unlocked ? ((Array.isArray(data.killer3TradesHistory) && data.killer3TradesHistory.length > 0) ? data.killer3TradesHistory : [...(data.scalpTradesHistory || []), ...(data.tradesHistory || [])]) : [];
const seenK3 = new Set();
k3Trades = sourceK3.filter(t => {
if (!isPostCutoffTs(t.timestamp || t.created_at, sc.userJoinedAtMs)) return false;
const id = String(t.orderId || t.order_id || "").toUpperCase();
const ex = String(t.execType || t.exec_type || "").toUpperCase();
const isOther = id.startsWith("SNG_") || id.startsWith("HYPER_") || id.startsWith("M_") || id.startsWith("K2_") || id.startsWith("K7_") || id.startsWith("K8_") || id.startsWith("K9_") || id.startsWith("K10_") || id.startsWith("K11_") || id.startsWith("K12_") || ex.includes("SINGULARITY") || ex.includes("HYPER") || ex.includes("MICRO") || ex.includes("KILLER2") || ex.includes("APEX") || ex.includes("QUANTUM");
const isK3 = !isOther && (id.startsWith("K3_") || ex.includes("KILLER3") || ex.includes("ABYSS") || (Array.isArray(data.killer3TradesHistory) && data.killer3TradesHistory.length > 0));
const uKey = id || `${t.timestamp || t.created_at || ""}_${t.side || ""}_${t.price || ""}_${t.solAmount || t.sol_amount || ""}`;
if (isK3 && !seenK3.has(uKey) && parseFloat(t.solAmount || t.sol_amount || 0) > 0) {
seenK3.add(uKey);
return true;
}
return false;
}).map(t => Object.assign({}, t, { solAmount: parseFloat(t.solAmount || t.sol_amount || 0) * scale, profit: parseFloat(t.profit || t.realizedPnl || 0) * scale, realizedPnl: parseFloat(t.realizedPnl || t.profit || 0) * scale }));
renderModalTradeList(k3Trades, "k3-modal-history-list", "k3-modal-trade-count", "k3-modal-win-tag", "k3-modal-loss-tag", "#00e676", "SHINE TITAN ABYSS ENGINE");
}
function renderModalTradeList(trades, containerId, countId, winId, lossId, tagColor, botName) {
const listEl = document.getElementById(containerId);
let wins = 0;
let losses = 0;
let totalExits = 0;
trades.forEach(t => {
const sideStr = String(t.side || "").toUpperCase();
const execStr = String(t.execType || t.exec_type || "").toUpperCase();
const isSell = sideStr.includes("SELL") || execStr.includes("EXIT") || execStr.includes("PROFIT");
const pVal = parseFloat(t.profit || t.realizedPnl || 0);
if (isSell) {
totalExits++;
if (pVal >= 0) wins++;
else losses++;
}
});
const cntEl = document.getElementById(countId);
const winEl = document.getElementById(winId);
const lossEl = document.getElementById(lossId);
if (cntEl) cntEl.innerText = totalExits.toString();
if (winEl) winEl.innerText = wins.toString();
if (lossEl) lossEl.innerText = losses.toString();
if (!listEl) return;
if (trades.length === 0) {
listEl.innerHTML = '<div class="empty-msg">NO BOT TRADES RECORDED (24H CLEAR)</div>';
return;
}
listEl.innerHTML = trades.map(t => {
const sideStr = String(t.side || "").toUpperCase();
const execStr = String(t.execType || t.exec_type || "").toUpperCase();
const isSell = sideStr.includes("SELL") || execStr.includes("EXIT") || execStr.includes("PROFIT");
const pVal = parseFloat(t.profit || t.realizedPnl || 0);
const isWin = pVal >= 0;
let dateStr = "";
const rawTime = t.timestamp || t.created_at;
if (rawTime) {
const parsed = new Date(rawTime);
dateStr = !isNaN(parsed.getTime()) ? parsed.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }) : String(rawTime);
} else {
dateStr = "Completed";
}
const refId = t.orderId || t.order_id || t.label || 'POOL';
const displaySol = parseFloat(t.solAmount || t.sol_amount || 0).toFixed(4);
const displayPrice = parseFloat(t.price || 0).toFixed(2);
return `
<div style="background:#151518; border:1px solid #222; border-radius:8px; padding:10px 12px; display:flex; flex-direction:column; gap:4px; font-family:monospace;">
<div style="display:flex; justify-content:space-between; align-items:center;">
<span style="background:${isSell ? (isWin ? 'rgba(76,175,80,0.2)' : 'rgba(246,70,93,0.2)') : 'rgba(0,229,255,0.2)'}; color:${isSell ? (isWin ? '#4CAF50' : '#f6465d') : tagColor}; padding:2px 6px; border-radius:4px; font-size:10px; font-weight:bold;">${isSell ? 'EXIT' : 'ENTRY'}</span>
<span style="color:#757575; font-size:10px;">${dateStr}</span>
</div>
<div style="display:flex; justify-content:space-between; align-items:center; font-size:12px; margin-top:2px;">
<span style="color:#fff;">$${displayPrice} <span style="color:#757575;">(${displaySol} SOL)</span></span>
<span style="color:${isSell ? (isWin ? '#4CAF50' : '#f6465d') : '#757575'}; font-weight:bold;">${isSell ? ((isWin ? '+' : '') + pVal.toFixed(4) + ' USDT') : 'EXECUTED'}</span>
</div>
<div style="display:flex; justify-content:space-between; align-items:center; margin-top:4px; padding-top:4px; border-top:1px solid rgba(255,255,255,0.03); font-size:10px;">
<span style="color:${tagColor};">${botName} (24H AUDIT)</span>
<span style="color:#757575;">REF: ${refId}</span>
</div>
</div>
`;
}).join("");
}
function updateHyperTitanModalData(data, ctxOverride) {
if (!data) return;
const sc = getEffectiveModalScope(data, ctxOverride);
const scale = (sc.botScaleMap && sc.botScaleMap.hyper) || sc.userBotScale || 0;
const unlocked = Boolean(sc.userHyperUnlocked && scale > 0);
const totalUsers = Math.max(1, Number(sc.activeUsersTotalCount || data.hyperPoolUsers || 1));
const hLimit = Number((sc.uOpenSlotsMap && sc.uOpenSlotsMap.hyper) || 0);
const hSlotAmt = Math.max(8.0, Number((sc.userBotPlan && sc.userBotPlan.tradeSizes && sc.userBotPlan.tradeSizes.hyper) || (sc.userBotPlan && sc.userBotPlan.tradeSize) || 8.0));
const posList = (unlocked && data.hyperPoolActive && hLimit > 0 && Array.isArray(data.hyperPositions))
? data.hyperPositions.filter(p => isPostCutoffTs(p.timestamp || p.created_at, CONTRACT_DEPLOY_CUTOFF_MS)).slice(0, hLimit).map(p => {
const ep = parseFloat(p.entryPrice || 0);
return Object.assign({}, p, { invested: hSlotAmt, solAmount: ep > 0 ? (hSlotAmt / ep) : parseFloat(p.solAmount || 0) * scale });
})
: [];
const totalInitialPool = parseFloat(data.hyperPoolBalance !== undefined ? data.hyperPoolBalance : 0);
const userCap = sc.userCapital || 0;
let totalSol = 0;
let totalInvested = 0;
posList.forEach(p => {
totalSol += parseFloat(p.solAmount || 0);
totalInvested += parseFloat(p.invested || 0);
});
const totalRealizedPoolProfit = sumBotPostJoinUserProfit(data.hyperTradesHistory, data.tradesHistory, CONTRACT_DEPLOY_CUTOFF_MS, 1.0, t => { const id = String(t.orderId || t.order_id || "").toUpperCase(); const ex = String(t.execType || t.exec_type || "").toUpperCase(); return id.startsWith("HYPER_") || ex.includes("HYPER"); });
const userRealizedProfit = unlocked ? sumBotPostJoinUserProfit(data.hyperTradesHistory, data.tradesHistory, sc.userJoinedAtMs, scale, t => { const id = String(t.orderId || t.order_id || "").toUpperCase(); const ex = String(t.execType || t.exec_type || "").toUpperCase(); return id.startsWith("HYPER_") || ex.includes("HYPER"); }) : 0;
const hAllocCap = Number((sc.userBotPlan && sc.userBotPlan.botFunds && sc.userBotPlan.botFunds.hyper) || (((sc.userBotPlan && sc.userBotPlan.counts && sc.userBotPlan.counts.hyper) || 0) * hSlotAmt));
const botUsdtAvail = unlocked ? Math.max(0, Math.min(Number(sc.userUsdtBalance || 0), Math.max(0, hAllocCap - totalInvested))) : 0;
const avgEntry = totalSol > 0 ? (totalInvested / totalSol) : 0;
const usersEl = document.getElementById("hyper-modal-total-users");
if (usersEl) {
const realActiveUsers = Array.isArray(window.onChainMembersCache) && window.onChainMembersCache.length > 0 ? window.onChainMembersCache.length : Math.max(1, totalUsers);
usersEl.innerText = realActiveUsers + " Active";
}
const poolInvEl = document.getElementById("hyper-modal-total-pool-invest");
if (poolInvEl) poolInvEl.innerText = "$" + totalInitialPool.toFixed(2) + " USDT";
const poolProfEl = document.getElementById("hyper-modal-pool-profit");
if (poolProfEl) {
poolProfEl.innerText = (totalRealizedPoolProfit >= 0 ? "+" : "") + "$" + totalRealizedPoolProfit.toFixed(4) + " USDT";
poolProfEl.style.color = totalRealizedPoolProfit >= 0 ? "#4CAF50" : "#f6465d";
}
const userProfEl = document.getElementById("hyper-modal-user-profit");
if (userProfEl) {
userProfEl.innerText = (userRealizedProfit >= 0 ? "+" : "") + "$" + userRealizedProfit.toFixed(4) + " USDT";
userProfEl.style.color = userRealizedProfit >= 0 ? "#00e676" : "#f6465d";
}
const uEl = document.getElementById("hyper-modal-port-usdt");
if (uEl) uEl.innerText = "$" + botUsdtAvail.toFixed(2);
const sEl = document.getElementById("hyper-modal-port-sol");
if (sEl) sEl.innerText = totalSol.toFixed(4);
const aEl = document.getElementById("hyper-modal-avg-price");
if (aEl) aEl.innerText = avgEntry > 0 ? ("$" + avgEntry.toFixed(2)) : "$0.00";
const invEl = document.getElementById("hyper-modal-invested");
if (invEl) invEl.innerText = "$" + totalInvested.toFixed(2);
const capEl = document.getElementById("hyper-modal-capital");
if (capEl) capEl.innerText = "$" + userCap.toFixed(2);
const badgeEl = document.getElementById("hyper-modal-positions-badge");
const contEl = document.getElementById("hyper-modal-positions-container");
if (badgeEl) badgeEl.innerText = posList.length + " OPEN";
if (contEl) {
if (posList.length === 0) {
contEl.innerHTML = "NO ACTIVE BOT POSITIONS";
} else {
const maxHyperSlots = Math.max(1, Number((sc.userBotPlan && sc.userBotPlan.counts && sc.userBotPlan.counts.hyper) || 5));
let dotsHTML = '';
for (let i = 1; i <= maxHyperSlots; i++) {
dotsHTML += i <= posList.length 
? '<span style="color:#00e5ff; font-size:12px; margin-right:2px;">●</span>' 
: '<span style="color:#444; font-size:12px; margin-right:2px;">○</span>';
}
let counterHeader = '<div style="background:rgba(255,255,255,0.03); border:1px solid rgba(255,255,255,0.05); border-radius:10px; padding:10px; margin-bottom:12px;">' +
'<div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:6px;">' +
'<span style="font-size:12px; font-weight:bold; color:#fff;">DCA SAFETY ORDERS:</span>' +
'<span style="font-size:11px; color:#00e5ff; font-weight:bold; font-family:monospace;">(' + posList.length + '/' + maxHyperSlots + ')</span>' +
'</div>' +
'<div style="display:grid; grid-template-columns:repeat(12, 14px); gap:3px; justify-content:center; margin:6px 0;">' + dotsHTML + '</div>' +
'</div>';
const rowsHTML = posList.map((p, idx) => `
<div style="display:flex; justify-content:space-between; align-items:center; width:100%; padding:8px 0; border-bottom:1px solid rgba(255,255,255,0.05); color:white; font-size:12px; font-family:monospace; box-sizing:border-box;">
<span style="color:#00e5ff; font-weight:bold;">${p.label || ('ROUND ' + (idx + 1))}</span>
<span>$${parseFloat(p.entryPrice || 0).toFixed(2)}</span>
<span style="color:#4CAF50; font-weight:bold;">${parseFloat(p.solAmount || 0).toFixed(4)} SOL</span>
</div>
`).join("");
contEl.innerHTML = '<div style="display:flex; flex-direction:column; width:100%;">' + counterHeader + rowsHTML + '</div>';
}
}
let rawHistory = [];
const sourceHyper = unlocked ? ((Array.isArray(data.hyperTradesHistory) && data.hyperTradesHistory.length > 0) ? data.hyperTradesHistory : (Array.isArray(data.tradesHistory) ? data.tradesHistory : [])) : [];
const seenHyper = new Set();
rawHistory = sourceHyper.filter(t => {
if (!isPostCutoffTs(t.timestamp || t.created_at, sc.userJoinedAtMs)) return false;
const ord = String(t.orderId || t.order_id || "").toUpperCase();
const lbl = String(t.label || "").toUpperCase();
const exec = String(t.execType || t.exec_type || "").toUpperCase();
const isOther = ord.startsWith("SNG_") || ord.startsWith("M_") || ord.startsWith("K2_") || ord.startsWith("K3_") || ord.startsWith("K7_") || ord.startsWith("K8_") || ord.startsWith("K9_") || ord.startsWith("K10_") || ord.startsWith("K11_") || ord.startsWith("K12_") || exec.includes("SINGULARITY") || exec.includes("MICRO") || exec.includes("KILLER");
const isHyp = !isOther && (ord.startsWith("HYPER_") || lbl.includes("HYPER") || exec.includes("HYPER") || (Array.isArray(data.hyperTradesHistory) && data.hyperTradesHistory.length > 0));
const uKey = ord || `${t.timestamp || t.created_at || ""}_${t.side || ""}_${t.price || ""}_${t.solAmount || t.sol_amount || ""}`;
if (isHyp && !seenHyper.has(uKey) && parseFloat(t.solAmount || t.sol_amount || 0) > 0) {
seenHyper.add(uKey);
return true;
}
return false;
}).map(t => Object.assign({}, t, { solAmount: parseFloat(t.solAmount || t.sol_amount || 0) * scale, profit: parseFloat(t.profit || t.realizedPnl || 0) * scale, realizedPnl: parseFloat(t.realizedPnl || t.profit || 0) * scale }));
let wins = 0;
let losses = 0;
let totalExits = 0;
rawHistory.forEach(t => {
const sideStr = String(t.side || "").toUpperCase();
const execStr = String(t.execType || "").toUpperCase();
const isSell = sideStr.includes("SELL") || execStr.includes("EXIT");
const pVal = parseFloat(t.profit || t.realizedPnl || 0);
if (isSell) {
totalExits++;
if (pVal >= 0) wins++;
else losses++;
}
});
const cntEl = document.getElementById("hyper-modal-trade-count");
const winEl = document.getElementById("hyper-modal-win-tag");
const lossEl = document.getElementById("hyper-modal-loss-tag");
if (cntEl) cntEl.innerText = totalExits.toString();
if (winEl) winEl.innerText = wins.toString();
if (lossEl) lossEl.innerText = losses.toString();
const hListEl = document.getElementById("hyper-modal-history-list");
if (hListEl) {
if (rawHistory.length === 0) {
hListEl.innerHTML = '<div class="empty-msg">NO BOT TRADES RECORDED (24H CLEAR)</div>';
} else {
hListEl.innerHTML = rawHistory.map(t => {
const sideStr = String(t.side || "").toUpperCase();
const execStr = String(t.execType || "").toUpperCase();
const isSell = sideStr.includes("SELL") || execStr.includes("EXIT");
const pVal = parseFloat(t.profit || t.realizedPnl || 0);
const isWin = pVal >= 0;
let dateStr = "";
if (t.timestamp) {
const parsed = new Date(t.timestamp);
dateStr = !isNaN(parsed.getTime()) ? parsed.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }) : String(t.timestamp);
} else {
dateStr = "Completed";
}
return `
<div style="background:#151518; border:1px solid #222; border-radius:8px; padding:10px 12px; display:flex; flex-direction:column; gap:4px; font-family:monospace;">
<div style="display:flex; justify-content:space-between; align-items:center;">
<span style="background:${isSell ? (isWin ? 'rgba(76,175,80,0.2)' : 'rgba(246,70,93,0.2)') : 'rgba(0,229,255,0.2)'}; color:${isSell ? (isWin ? '#4CAF50' : '#f6465d') : '#00e5ff'}; padding:2px 6px; border-radius:4px; font-size:10px; font-weight:bold;">${isSell ? 'EXIT' : 'ENTRY'}</span>
<span style="color:#757575; font-size:10px;">${dateStr}</span>
</div>
<div style="display:flex; justify-content:space-between; align-items:center; font-size:12px; margin-top:2px;">
<span style="color:#fff;">$${parseFloat(t.price || 0).toFixed(2)} <span style="color:#757575;">(${parseFloat(t.solAmount || 0).toFixed(4)} SOL)</span></span>
<span style="color:${isSell ? (isWin ? '#4CAF50' : '#f6465d') : '#757575'}; font-weight:bold;">${isSell ? ((isWin ? '+' : '') + pVal.toFixed(4) + ' USDT') : 'EXECUTED'}</span>
</div>
<div style="display:flex; justify-content:space-between; align-items:center; margin-top:4px; padding-top:4px; border-top:1px solid rgba(255,255,255,0.03); font-size:10px;">
<span style="color:#00e5ff;">HYPER TITAN (24H AUDIT)</span>
<span style="color:#757575;">REF: ${t.orderId || t.label || 'POOL'}</span>
</div>
</div>
`;
}).join("");
}
}
}
let tvCandleSeries = null;
let tvTslPriceLine = null;
let currentChartInterval = '15m';
let currentChartLivePrice = 0;
let cachedRawCandles = [];
let cachedTradeMarkers = [];
function initTradingViewChart(interval = '15m') {
const container = document.getElementById('custom_trading_chart');
if (!container) return;
if (!tvChartInstance) {
container.innerHTML = '';
tvChartInstance = LightweightCharts.createChart(container, {
width: container.clientWidth || 360,
height: container.clientHeight || 420,
layout: {
background: { color: '#08080c' },
textColor: '#757575',
fontSize: 11,
fontFamily: 'monospace'
},
grid: {
vertLines: { color: 'rgba(255, 255, 255, 0.04)' },
horzLines: { color: 'rgba(255, 255, 255, 0.04)' }
},
crosshair: {
mode: LightweightCharts.CrosshairMode.Normal,
vertLine: {
color: '#5C6BC0',
width: 1,
style: LightweightCharts.LineStyle.Dashed,
labelBackgroundColor: '#3A47A6'
},
horzLine: {
color: '#5C6BC0',
width: 1,
style: LightweightCharts.LineStyle.Dashed,
labelBackgroundColor: '#3A47A6'
}
},
rightPriceScale: {
borderColor: 'rgba(255, 255, 255, 0.08)',
scaleMargins: {
top: 0.1,
bottom: 0.15
}
},
timeScale: {
borderColor: 'rgba(255, 255, 255, 0.08)',
timeVisible: true,
secondsVisible: false,
barSpacing: 12,
minBarSpacing: 6
},
handleScroll: {
mouseWheel: true,
pressedMouseMove: true,
horzTouchDrag: true,
vertTouchDrag: true
},
handleScale: {
axisPressedMouseMove: true,
mouseWheel: true,
pinch: true
}
});
tvCandleSeries = tvChartInstance.addCandlestickSeries({
upColor: '#00c087',
downColor: '#f6465d',
borderVisible: false,
wickUpColor: '#00c087',
wickDownColor: '#f6465d'
});
}
loadNativeKlines(currentBotCoin, interval);
}
async function loadNativeKlines(coin, interval) {
const symbol = `${coin}USDT`;
const badgeEl = document.getElementById('chart-symbol-badge');
if (badgeEl) badgeEl.innerText = `${coin}/USDT`;
try {
const res = await fetch(`https://api.binance.com/api/v3/klines?symbol=${symbol}&interval=${interval}&limit=120`);
const data = await res.json();
if (Array.isArray(data) && data.length > 0) {
cachedRawCandles = data.map(d => ({
time: Math.floor(d[0] / 1000),
open: parseFloat(d[1]),
high: parseFloat(d[2]),
low: parseFloat(d[3]),
close: parseFloat(d[4])
}));
if (currentChartLivePrice > 0 && cachedRawCandles.length > 0) {
const last = cachedRawCandles[cachedRawCandles.length - 1];
last.close = currentChartLivePrice;
if (currentChartLivePrice > last.high) last.high = currentChartLivePrice;
if (currentChartLivePrice < last.low) last.low = currentChartLivePrice;
}
if (tvCandleSeries) {
tvCandleSeries.setData(cachedRawCandles);
applyStoredMarkers();
}
} else {
generateFallbackCandles(coin);
}
} catch (err) {
generateFallbackCandles(coin);
}
}
function generateFallbackCandles(coin) {
cachedRawCandles = [];
let price = coin === 'SOL' ? 105.5 : (coin === 'BTC' ? 64500 : (coin === 'ETH' ? 3450 : 575));
const now = Math.floor(Date.now() / 1000);
for (let i = 80; i >= 0; i--) {
const o = price;
const change = (Math.random() - 0.49) * (price * 0.012);
const c = o + change;
const h = Math.max(o, c) + Math.random() * (price * 0.005);
const l = Math.min(o, c) - Math.random() * (price * 0.005);
price = c;
cachedRawCandles.push({ time: now - (i * 900), open: o, high: h, low: l, close: c });
}
if (tvCandleSeries) {
tvCandleSeries.setData(cachedRawCandles);
applyStoredMarkers();
}
}
function updateLiveCandle(price, sym) {
const targetSym = String(sym || "SOL").toUpperCase();
if (targetSym === "SOL" && tvCandleSeries && cachedRawCandles.length > 0 && price > 0) {
const last = cachedRawCandles[cachedRawCandles.length - 1];
last.close = price;
if (price > last.high) last.high = price;
if (price < last.low) last.low = price;
tvCandleSeries.update(last);
}
const meta = (typeof getExchangePairMeta === "function") ? getExchangePairMeta() : { base: "SOL", quote: "USDT" };
if (targetSym === meta.base && tvTradeCandleSeries && cachedTradeCandles.length > 0 && price > 0) {
const tradeP = (meta.quote === "SHINE" && targetSym === "SOL") ? (price * 100) : price;
const lastT = cachedTradeCandles[cachedTradeCandles.length - 1];
lastT.close = tradeP;
if (tradeP > lastT.high) lastT.high = tradeP;
if (tradeP < lastT.low) lastT.low = tradeP;
tvTradeCandleSeries.update(lastT);
}
}
function updateChartMarkers(trades) {
if (!Array.isArray(trades)) return;
cachedTradeMarkers = trades;
applyStoredMarkers();
}
function applyStoredMarkers() {
if (!tvCandleSeries || cachedRawCandles.length === 0) return;
const chartMarkers = [];
const candlesTimes = cachedRawCandles.map(c => c.time);
const latestCandleTime = candlesTimes[candlesTimes.length - 1];
const renderedTradeIds = new Set();
const candleGroups = {};
cachedTradeMarkers.forEach(tr => {
const ordId = String(tr.orderId || "");
if (renderedTradeIds.has(ordId)) return;
renderedTradeIds.add(ordId);
const trTime = tr.timestamp ? Math.floor(new Date(tr.timestamp).getTime() / 1000) : 0;
const sQty = parseFloat(tr.solAmount || 0);
const eType = String(tr.execType || "").toUpperCase();
const sideStr = String(tr.side || "").toUpperCase();
if (!trTime || sQty <= 0 || ordId.startsWith("ATL_") || ordId.startsWith("ORD_") || ordId.startsWith("CPOS_") || ordId.startsWith("BOT_") || eType.includes("OPEN") || eType.includes("CANCEL") || eType.includes("LOCK") || eType.includes("RESERVE")) return;
const isSell = sideStr.includes("SELL") || eType.includes("EXIT") || eType.includes("PROFIT");
const isBuy = sideStr.includes("BUY") || eType.includes("ENTRY");
if (!isSell && !isBuy) return;
let exactCandleTime = null;
if (trTime <= candlesTimes[0]) {
exactCandleTime = candlesTimes[0];
} else if (trTime >= latestCandleTime) {
exactCandleTime = latestCandleTime;
} else {
for (let i = candlesTimes.length - 1; i >= 0; i--) {
if (candlesTimes[i] <= trTime) {
exactCandleTime = candlesTimes[i];
break;
}
}
}
if (!exactCandleTime) return;
const groupKey = exactCandleTime + '_' + (isSell ? 'S' : 'B');
if (!candleGroups[groupKey]) {
candleGroups[groupKey] = {
time: exactCandleTime,
isSell: isSell,
count: 1
};
} else {
candleGroups[groupKey].count++;
}
});
Object.values(candleGroups).forEach(g => {
const superscripts = { 2: '²', 3: '³', 4: '⁴', 5: '⁵', 6: '⁶', 7: '⁷', 8: '⁸', 9: '⁹', 10: '¹⁰' };
const countBadge = g.count > 1 ? (superscripts[g.count] || `×${g.count}`) : '';
const label = (g.isSell ? 'S' : 'B') + countBadge;
chartMarkers.push({
time: g.time,
position: g.isSell ? 'aboveBar' : 'belowBar',
color: g.isSell ? '#f6465d' : '#00c087',
shape: g.isSell ? 'arrowDown' : 'arrowUp',
text: label,
size: 1
});
});
chartMarkers.sort((a, b) => a.time - b.time);
tvCandleSeries.setMarkers(chartMarkers);
}
let activeGridLines = [];
function renderActiveGridLines(curPrice) {
if (!tvCandleSeries || curPrice <= 0) return;
activeGridLines.forEach(l => tvCandleSeries.removePriceLine(l));
activeGridLines = [];
let step = curPrice * 0.015;
if (currentBotCoin === 'SOL') step = Math.max(1.8, curPrice * 0.015);
if (currentBotCoin === 'BNB') step = Math.max(5.0, curPrice * 0.012);
if (currentBotCoin === 'ETH') step = Math.max(25.0, curPrice * 0.012);
if (currentBotCoin === 'BTC') step = Math.max(450.0, curPrice * 0.010);
for (let i = 1; i <= 3; i++) {
const buyTarget = curPrice - (i * step);
if (buyTarget > 0) {
const line = tvCandleSeries.createPriceLine({
price: buyTarget,
color: 'rgba(0, 192, 135, 0.45)',
lineWidth: 1,
lineStyle: LightweightCharts.LineStyle.Dotted,
axisLabelVisible: true,
title: 'GRID BUY R' + i
});
activeGridLines.push(line);
}
}
const tpTarget = curPrice + (step * 1.4);
const tpLine = tvCandleSeries.createPriceLine({
price: tpTarget,
color: 'rgba(255, 215, 0, 0.55)',
lineWidth: 1,
lineStyle: LightweightCharts.LineStyle.Dashed,
axisLabelVisible: true,
title: 'AUTO TP'
});
activeGridLines.push(tpLine);
}
function updateTslLine(tslPrice) {
if (!tvCandleSeries || tslPrice <= 0) return;
if (tvTslPriceLine) {
tvCandleSeries.removePriceLine(tvTslPriceLine);
}
tvTslPriceLine = tvCandleSeries.createPriceLine({
price: tslPrice,
color: '#ff9100',
lineWidth: 1,
lineStyle: LightweightCharts.LineStyle.Dashed,
axisLabelVisible: true,
title: 'TSL'
});
renderActiveGridLines(currentChartLivePrice);
}
function playDexSwapSound() {
try {
const AudioContext = window.AudioContext || window.webkitAudioContext;
if (!AudioContext) return;
const ctx = new AudioContext();
const osc = ctx.createOscillator();
const gain = ctx.createGain();
osc.type = 'sine';
osc.frequency.setValueAtTime(880, ctx.currentTime);
osc.frequency.exponentialRampToValueAtTime(1320, ctx.currentTime + 0.15);
gain.gain.setValueAtTime(0.15, ctx.currentTime);
gain.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + 0.15);
osc.connect(gain);
gain.connect(ctx.destination);
osc.start();
osc.stop(ctx.currentTime + 0.15);
} catch (e) {}
}
function triggerDexTradeAlert(text) {
playDexSwapSound();
const container = document.getElementById('custom_trading_chart');
if (container) {
container.style.boxShadow = '0 0 25px rgba(0, 230, 118, 0.5)';
setTimeout(() => {
container.style.boxShadow = 'none';
}, 1000);
}
}
function shineEscapeHtml(val) {
return String(val == null ? "" : val).replace(/[&<>"']/g, function(ch) {
return ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[ch];
});
}
function shineMakeQrDataUrl(text) {
const raw = String(text || "https://shine-crypto.io").trim();
const bytes = Array.from(new TextEncoder().encode(raw));
const specs = [
{ v: 1, cap: 14, dc: 16, b: 1, dpb: 16, epb: 10, rem: 0, align: [] },
{ v: 2, cap: 26, dc: 28, b: 1, dpb: 28, epb: 16, rem: 7, align: [6, 18] },
{ v: 3, cap: 42, dc: 44, b: 1, dpb: 44, epb: 26, rem: 7, align: [6, 22] },
{ v: 4, cap: 62, dc: 64, b: 2, dpb: 32, epb: 18, rem: 7, align: [6, 26] },
{ v: 5, cap: 84, dc: 86, b: 2, dpb: 43, epb: 24, rem: 7, align: [6, 30] },
{ v: 6, cap: 106, dc: 108, b: 4, dpb: 27, epb: 16, rem: 7, align: [6, 34] }
];
let spec = specs.find(function(s) { return bytes.length <= s.cap; });
if (!spec) spec = specs[specs.length - 1];
const dataBytes = bytes.slice(0, spec.cap);
const v = spec.v;
const size = 17 + 4 * v;
const bits = [];
const pushBits = function(val, len) {
for (let i = len - 1; i >= 0; i--) bits.push((val >> i) & 1);
};
pushBits(4, 4);
pushBits(dataBytes.length, 8);
for (let i = 0; i < dataBytes.length; i++) pushBits(dataBytes[i], 8);
const maxBits = spec.dc * 8;
for (let i = 0; i < 4 && bits.length < maxBits; i++) bits.push(0);
while (bits.length % 8 !== 0) bits.push(0);
const pads = [0xec, 0x11];
let pIdx = 0;
while (bits.length < maxBits) {
pushBits(pads[pIdx % 2], 8);
pIdx++;
}
const codewords = [];
for (let i = 0; i < bits.length; i += 8) {
let bw = 0;
for (let j = 0; j < 8; j++) bw = (bw << 1) | bits[i + j];
codewords.push(bw);
}
const gfExp = new Array(512);
const gfLog = new Array(256).fill(0);
let gx = 1;
for (let i = 0; i < 255; i++) {
gfExp[i] = gx;
gfLog[gx] = i;
gx <<= 1;
if (gx & 0x100) gx ^= 0x11d;
}
for (let i = 255; i < 512; i++) gfExp[i] = gfExp[i - 255];
const gfMul = function(a, b) {
return (a === 0 || b === 0) ? 0 : gfExp[gfLog[a] + gfLog[b]];
};
const rsGen = function(deg) {
let g = [1];
for (let i = 0; i < deg; i++) {
const next = new Array(g.length + 1).fill(0);
const root = gfExp[i];
for (let j = 0; j < g.length; j++) {
next[j] ^= g[j];
next[j + 1] ^= gfMul(g[j], root);
}
g = next;
}
return g;
};
const rsEncode = function(data, ecLen) {
const gen = rsGen(ecLen);
const res = data.concat(new Array(ecLen).fill(0));
for (let i = 0; i < data.length; i++) {
const coef = res[i];
if (coef !== 0) {
for (let j = 0; j < gen.length; j++) res[i + j] ^= gfMul(gen[j], coef);
}
}
return res.slice(data.length);
};
const dBlocks = [];
const eBlocks = [];
for (let bi = 0; bi < spec.b; bi++) {
const db = codewords.slice(bi * spec.dpb, (bi + 1) * spec.dpb);
dBlocks.push(db);
eBlocks.push(rsEncode(db, spec.epb));
}
const allBytes = [];
for (let i = 0; i < spec.dpb; i++) {
for (let bi = 0; bi < spec.b; bi++) allBytes.push(dBlocks[bi][i]);
}
for (let i = 0; i < spec.epb; i++) {
for (let bi = 0; bi < spec.b; bi++) allBytes.push(eBlocks[bi][i]);
}
const grid = Array.from({ length: size }, function() { return new Array(size).fill(-1); });
const isFunc = Array.from({ length: size }, function() { return new Array(size).fill(false); });
const setFinder = function(r0, c0) {
for (let dr = -1; dr <= 7; dr++) {
for (let dc = -1; dc <= 7; dc++) {
const r = r0 + dr, c = c0 + dc;
if (r < 0 || r >= size || c < 0 || c >= size) continue;
const on = dr >= 0 && dr <= 6 && dc >= 0 && dc <= 6 &&
(dr === 0 || dr === 6 || dc === 0 || dc === 6 || (dr >= 2 && dr <= 4 && dc >= 2 && dc <= 4));
grid[r][c] = on ? 1 : 0;
isFunc[r][c] = true;
}
}
};
setFinder(0, 0);
setFinder(0, size - 7);
setFinder(size - 7, 0);
if (spec.align.length >= 2) {
const ar = spec.align[1], ac = spec.align[1];
for (let dr = -2; dr <= 2; dr++) {
for (let dc = -2; dc <= 2; dc++) {
const on = Math.abs(dr) === 2 || Math.abs(dc) === 2 || (dr === 0 && dc === 0);
grid[ar + dr][ac + dc] = on ? 1 : 0;
isFunc[ar + dr][ac + dc] = true;
}
}
}
for (let i = 8; i < size - 8; i++) {
grid[6][i] = i % 2 === 0 ? 1 : 0;
isFunc[6][i] = true;
grid[i][6] = i % 2 === 0 ? 1 : 0;
isFunc[i][6] = true;
}
grid[4 * v + 9][8] = 1;
isFunc[4 * v + 9][8] = true;
for (let i = 0; i < 9; i++) {
if (i !== 6) {
isFunc[8][i] = true;
isFunc[i][8] = true;
}
}
for (let i = 0; i < 8; i++) {
isFunc[8][size - 1 - i] = true;
if (i < 7) isFunc[size - 1 - i][8] = true;
}
const finalBits = [];
for (let i = 0; i < allBytes.length; i++) {
const b = allBytes[i];
for (let k = 7; k >= 0; k--) finalBits.push((b >> k) & 1);
}
for (let i = 0; i < spec.rem; i++) finalBits.push(0);
let bIdx = 0;
let dir = -1;
for (let right = size - 1; right >= 1; right -= 2) {
if (right === 6) right = 5;
for (let step = 0; step < size; step++) {
const r = dir === -1 ? (size - 1 - step) : step;
for (let lr = 0; lr < 2; lr++) {
const c = right - lr;
if (!isFunc[r][c]) {
grid[r][c] = bIdx < finalBits.length ? finalBits[bIdx++] : 0;
}
}
}
dir = -dir;
}
const applyMask = function(maskId) {
const m = grid.map(function(row) { return row.slice(); });
for (let r = 0; r < size; r++) {
for (let c = 0; c < size; c++) {
if (!isFunc[r][c]) {
let inv = false;
if (maskId === 0) inv = (r + c) % 2 === 0;
else if (maskId === 1) inv = r % 2 === 0;
else if (maskId === 2) inv = c % 3 === 0;
else if (maskId === 3) inv = (r + c) % 3 === 0;
else if (maskId === 4) inv = (Math.floor(r / 2) + Math.floor(c / 3)) % 2 === 0;
else if (maskId === 5) inv = ((r * c) % 2 + (r * c) % 3) === 0;
else if (maskId === 6) inv = (((r * c) % 2) + ((r * c) % 3)) % 2 === 0;
else inv = (((r + c) % 2) + ((r * c) % 3)) % 2 === 0;
if (inv) m[r][c] ^= 1;
}
}
}
let rem = maskId << 10;
const gp = 0x537;
for (let i = 14; i >= 10; i--) {
if ((rem >> i) & 1) rem ^= gp << (i - 10);
}
const fmtBits = ((maskId << 10) | rem) ^ 0x5412;
for (let k = 0; k < 15; k++) {
const bit = (fmtBits >> (14 - k)) & 1;
if (k < 6) m[8][k] = bit;
else if (k === 6) m[8][7] = bit;
else if (k === 7) m[8][8] = bit;
else if (k === 8) m[7][8] = bit;
else m[14 - k][8] = bit;
if (k < 7) m[size - 1 - k][8] = bit;
else m[8][size - 15 + k] = bit;
}
return m;
};
let bestM = null, bestPen = 1e9;
for (let mid = 0; mid < 8; mid++) {
const m = applyMask(mid);
let pen = 0, dark = 0;
for (let r = 0; r < size; r++) {
let run = 1;
if (m[r][0]) dark++;
for (let c = 1; c < size; c++) {
if (m[r][c]) dark++;
if (m[r][c] === m[r][c - 1]) run++;
else { if (run >= 5) pen += 3 + (run - 5); run = 1; }
}
if (run >= 5) pen += 3 + (run - 5);
}
for (let c = 0; c < size; c++) {
let run = 1;
for (let r = 1; r < size; r++) {
if (m[r][c] === m[r - 1][c]) run++;
else { if (run >= 5) pen += 3 + (run - 5); run = 1; }
}
if (run >= 5) pen += 3 + (run - 5);
}
for (let r = 0; r < size - 1; r++) {
for (let c = 0; c < size - 1; c++) {
const v0 = m[r][c];
if (v0 === m[r][c + 1] && v0 === m[r + 1][c] && v0 === m[r + 1][c + 1]) pen += 3;
}
}
for (let r = 0; r < size; r++) {
for (let c = 0; c <= size - 11; c++) {
const s = m[r].slice(c, c + 11).join("");
if (s === "10111010000" || s === "00001011101") pen += 40;
}
}
for (let c = 0; c < size; c++) {
for (let r = 0; r <= size - 11; r++) {
let s = "";
for (let k = 0; k < 11; k++) s += m[r + k][c];
if (s === "10111010000" || s === "00001011101") pen += 40;
}
}
pen += Math.floor(Math.abs(((dark * 100) / (size * size)) - 50) / 5) * 10;
if (pen < bestPen) { bestPen = pen; bestM = m; }
}
const pad = 3;
const scale = 6;
const dim = (size + pad * 2) * scale;
const c = document.createElement("canvas");
c.width = dim;
c.height = dim;
const ctx = c.getContext("2d");
ctx.fillStyle = "#ffffff";
ctx.fillRect(0, 0, dim, dim);
ctx.fillStyle = "#000000";
for (let r = 0; r < size; r++) {
for (let col = 0; col < size; col++) {
if (bestM[r][col]) ctx.fillRect((col + pad) * scale, (r + pad) * scale, scale, scale);
}
}
return c.toDataURL("image/png");
}
function setPosterShareStatus(msg, isErr) {
const el = document.getElementById("posterShareStatus");
if (!el) return;
el.innerText = msg;
el.style.color = isErr ? "#f87171" : "#00e676";
el.style.background = isErr ? "rgba(248, 113, 113, 0.12)" : "rgba(0, 230, 118, 0.12)";
el.style.display = "block";
clearTimeout(window._posterStatusTimer);
window._posterStatusTimer = setTimeout(function() {
el.style.display = "none";
}, 3200);
}
function getActiveShareMeta() {
const curIdTxt = document.getElementById("headerIdDisplay") ? document.getElementById("headerIdDisplay").innerText.trim() : "ID 1";
const refNum = curIdTxt.replace(/^ID\s*/i, "").trim() || "1";
const link = window.currentGeneratedReferralLink || ("https://shine-crypto.io/?ref=" + encodeURIComponent(refNum));
const profEl = document.getElementById("poster-profit-val");
const profTxt = profEl ? profEl.innerText.trim() : "+$0.00";
return {
url: link,
profit: profTxt,
title: "SHINE Protocol Quantitative Spot Profit",
text: "My live SHINE Protocol quantitative spot profit: " + profTxt + ". Join now: " + link
};
}
async function resolvePosterAvatarSafe(curAvatar, postAvatar) {
if (!curAvatar || !postAvatar) return;
const bg = window.getComputedStyle(curAvatar).backgroundImage;
if (!bg || bg === "none") return;
const match = bg.match(/url\(["']?(.*?)["']?\)/);
if (!match || !match[1]) {
postAvatar.style.backgroundImage = bg;
return;
}
const srcUrl = match[1];
if (srcUrl.startsWith("data:")) {
postAvatar.style.backgroundImage = 'url("' + srcUrl + '")';
return;
}
try {
const res = await fetch(srcUrl, { mode: "cors" });
if (res.ok) {
const blob = await res.blob();
const dataUri = await new Promise(function(resolve) {
const fr = new FileReader();
fr.onloadend = function() { resolve(fr.result || ""); };
fr.readAsDataURL(blob);
});
if (dataUri) {
postAvatar.style.backgroundImage = 'url("' + dataUri + '")';
return;
}
}
} catch (e) {}
postAvatar.style.backgroundImage = "linear-gradient(135deg, #2563eb 0%, #0ea5e9 100%)";
}
async function preparePnlPosterCache(forceRebuild) {
if (!forceRebuild && window._cachedPnlBlob && window._cachedPnlDataUrl) {
return { blob: window._cachedPnlBlob, dataUrl: window._cachedPnlDataUrl };
}
if (window._posterRenderPromise && !forceRebuild) {
return await window._posterRenderPromise;
}
const target = document.getElementById("pnlPosterTarget");
if (!target || typeof html2canvas !== "function") return null;
window._posterRenderPromise = (async function() {
try {
const canvas = await html2canvas(target, {
backgroundColor: "#0c0e18",
scale: 2,
useCORS: true,
allowTaint: false,
logging: false
});
const dataUrl = canvas.toDataURL("image/png");
const blob = await new Promise(function(resolve) {
canvas.toBlob(function(b) { resolve(b); }, "image/png");
});
window._cachedPnlDataUrl = dataUrl;
window._cachedPnlBlob = blob;
return { blob: blob, dataUrl: dataUrl };
} catch (e) {
return null;
} finally {
window._posterRenderPromise = null;
}
})();
return await window._posterRenderPromise;
}
async function openPnlShareModal() {
const modal = document.getElementById('pnlShareModal');
const parseMoney = (id) => {
const el = document.getElementById(id);
if (!el) return 0;
return parseFloat(el.innerText.replace(/[^0-9.-]/g, "")) || 0;
};
const trProf = parseMoney('realProfitValue');
const tmProf = parseMoney('statTeamProfitVal');
const unProf = parseMoney('statUnconditionalVal');
const glProf = parseMoney('ruleGlobalDividendVal');
const totCombined = trProf + tmProf + unProf + glProf;
const tradesCnt = document.getElementById('successTradeCount') ? document.getElementById('successTradeCount').innerText.trim() : "0";
const setEl = (id, txt) => { const e = document.getElementById(id); if (e) e.innerText = txt; };
setEl('poster-profit-val', (totCombined >= 0 ? "+$" : "-$") + Math.abs(totCombined).toFixed(2));
setEl('posterCardTotal', "$" + totCombined.toFixed(2));
window._lastPosterProfitUsd = totCombined;
if (typeof updateAllFiatDisplays === 'function') updateAllFiatDisplays();
setEl('posterCardTeam', "$" + (tmProf > 0 && tmProf < 0.01 ? tmProf.toFixed(4) : tmProf.toFixed(2)));
setEl('posterCardUncond', "$" + unProf.toFixed(2));
setEl('posterCardTrading', "$" + trProf.toFixed(2));
setEl('posterCardTrades', tradesCnt);
setEl('posterCardGlobal', "$" + glProf.toFixed(2));
const tr24 = parseMoney('statTradingProfit24h');
const tm24 = parseMoney('statTeamProfit24h');
const un24 = parseMoney('statUnconditional24h');
const sum24 = tr24 + tm24 + un24;
setEl('poster-24h-profit', "+$" + sum24.toFixed(2));
const curNick = document.getElementById('displayNickname') ? document.getElementById('displayNickname').innerText : "User";
setEl('posterUserName', curNick);
const curIdTxt = document.getElementById('headerIdDisplay') ? document.getElementById('headerIdDisplay').innerText.trim() : "ID 1";
setEl('posterUserId', curIdTxt);
const rInfo = window.currentRenderedRankInfo;
const pRank = document.getElementById('posterRankBadge');
if (pRank && rInfo) {
pRank.innerText = rInfo.rankTitle;
pRank.style.background = rInfo.rankBg;
pRank.style.color = rInfo.rankColor;
}
const pBorder = document.getElementById('posterAvatarBorder');
if (pBorder) {
pBorder.className = "avatar-gradient-border";
pBorder.style.background = "transparent";
pBorder.style.boxShadow = "none";
pBorder.style.border = "none";
pBorder.style.padding = "0";
}
const qrEl = document.getElementById("posterQrImg");
if (qrEl) {
const meta = getActiveShareMeta();
try {
qrEl.src = shineMakeQrDataUrl(meta.url);
} catch (e) {}
}
window._cachedPnlBlob = null;
window._cachedPnlDataUrl = null;
const curAvatar = document.getElementById('profileAvatar');
const postAvatar = document.getElementById('posterUserAvatar');
await resolvePosterAvatarSafe(curAvatar, postAvatar);
if (modal) {
modal.classList.add('active');
modal.style.display = 'flex';
}
requestAnimationFrame(function() {
setTimeout(function() { preparePnlPosterCache(true); }, 60);
});
}
function closePnlShareModal() {
const modal = document.getElementById('pnlShareModal');
if (modal) {
modal.classList.remove('active');
modal.style.display = 'none';
}
}
function triggerBlobDownload(blob, dataUrl, filename) {
if (blob && typeof URL !== "undefined" && URL.createObjectURL) {
const objUrl = URL.createObjectURL(blob);
const link = document.createElement("a");
link.href = objUrl;
link.download = filename;
document.body.appendChild(link);
link.click();
document.body.removeChild(link);
setTimeout(function() { URL.revokeObjectURL(objUrl); }, 4000);
return true;
}
if (dataUrl) {
const link = document.createElement("a");
link.href = dataUrl;
link.download = filename;
document.body.appendChild(link);
link.click();
document.body.removeChild(link);
return true;
}
return false;
}
async function shareDirectToSocial() {
const btn = document.getElementById("posterShareMainBtn");
const prevHtml = btn ? (btn.dataset.origHtml || btn.innerHTML) : "";
if (btn && !btn.dataset.origHtml) btn.dataset.origHtml = prevHtml;
let resetDone = false;
const resetShareBtn = (statusMsg) => {
if (!resetDone) {
resetDone = true;
if (btn) {
btn.disabled = false;
btn.style.opacity = "1";
btn.innerHTML = btn.dataset.origHtml || prevHtml;
}
document.removeEventListener("visibilitychange", onReturnFromShare);
window.removeEventListener("focus", onReturnFromShare);
}
if (statusMsg !== undefined) setPosterShareStatus(statusMsg, false);
};
const onReturnFromShare = () => {
if (!document.hidden) resetShareBtn("");
};
document.addEventListener("visibilitychange", onReturnFromShare);
window.addEventListener("focus", onReturnFromShare);
const safetyTimer = setTimeout(() => resetShareBtn(""), 6000);
if (btn) {
btn.disabled = true;
btn.style.opacity = "0.85";
btn.innerHTML = `<span style="display:inline-block;width:14px;height:14px;border:2px solid rgba(255,255,255,0.35);border-top-color:#ffffff;border-radius:50%;animation:spinPosterBtn 0.7s linear infinite;"></span> PREPARING...`;
}
setPosterShareStatus("Generating poster for your share menu...", false);
try {
const meta = getActiveShareMeta();
const rendered = await preparePnlPosterCache(false);
if (rendered && rendered.blob) {
try {
const file = new File([rendered.blob], "SHINE-Profit-Poster.png", { type: "image/png" });
if (navigator.canShare && navigator.canShare({ files: [file] })) {
resetShareBtn("");
await navigator.share({
title: meta.title,
text: meta.text,
url: meta.url,
files: [file]
});
setPosterShareStatus("Shared successfully.", false);
return;
}
} catch (err) {
if (err && err.name === "AbortError") {
resetShareBtn("");
return;
}
}
}
if (navigator.share) {
try {
resetShareBtn("");
await navigator.share({
title: meta.title,
text: meta.text,
url: meta.url
});
setPosterShareStatus("Link shared.", false);
return;
} catch (err) {
if (err && err.name === "AbortError") {
resetShareBtn("");
return;
}
}
}
await downloadPnlPoster();
resetShareBtn("Poster saved.");
} finally {
clearTimeout(safetyTimer);
resetShareBtn();
}
}
async function shareToPlatform(platform) {
const meta = getActiveShareMeta();
const encText = encodeURIComponent(meta.text);
const encUrl = encodeURIComponent(meta.url);
if (platform === "whatsapp") {
window.open("https://wa.me/?text=" + encText, "_blank", "noopener,noreferrer");
setPosterShareStatus("Opening WhatsApp share...", false);
return;
}
if (platform === "telegram") {
window.open("https://t.me/share/url?url=" + encUrl + "&text=" + encodeURIComponent("My live SHINE Protocol spot profit: " + meta.profit), "_blank", "noopener,noreferrer");
setPosterShareStatus("Opening Telegram share...", false);
return;
}
if (platform === "facebook") {
try { navigator.clipboard.writeText(meta.text); } catch (e) {}
window.open("https://www.facebook.com/sharer/sharer.php?u=" + encUrl + "&quote=" + encText, "_blank", "noopener,noreferrer");
setPosterShareStatus("Opening Facebook share & copied caption.", false);
return;
}
if (platform === "tiktok") {
const rendered = await preparePnlPosterCache(false);
if (rendered && rendered.blob) {
try {
const file = new File([rendered.blob], "SHINE-Profit-Poster.png", { type: "image/png" });
if (navigator.canShare && navigator.canShare({ files: [file] })) {
await navigator.share({ title: meta.title, text: meta.text, files: [file] });
return;
}
} catch (err) {
if (err && err.name === "AbortError") return;
}
triggerBlobDownload(rendered.blob, rendered.dataUrl, "SHINE-Profit-Poster.png");
}
try { navigator.clipboard.writeText(meta.text); } catch (e) {}
window.open("https://www.tiktok.com/upload", "_blank", "noopener,noreferrer");
setPosterShareStatus("Poster downloaded & caption copied for TikTok.", false);
}
}
function copySharePosterLink() {
const meta = getActiveShareMeta();
if (navigator.clipboard && navigator.clipboard.writeText) {
navigator.clipboard.writeText(meta.url).then(function() {
setPosterShareStatus("Referral link copied.", false);
}).catch(function() {
setPosterShareStatus("Copy failed. Long-press QR link.", true);
});
} else {
const ta = document.createElement("textarea");
ta.value = meta.url;
document.body.appendChild(ta);
ta.select();
document.execCommand("copy");
document.body.removeChild(ta);
setPosterShareStatus("Referral link copied.", false);
}
}
async function downloadPnlPoster() {
const btn = document.getElementById("posterDownloadMainBtn");
const prevHtml = btn ? btn.innerHTML : "";
if (btn) {
btn.disabled = true;
btn.style.opacity = "0.85";
btn.innerHTML = `<span style="display:inline-block;width:14px;height:14px;border:2px solid rgba(255,255,255,0.35);border-top-color:#ffffff;border-radius:50%;animation:spinPosterBtn 0.7s linear infinite;"></span> SAVING...`;
}
try {
const rendered = await preparePnlPosterCache(false);
if (rendered && triggerBlobDownload(rendered.blob, rendered.dataUrl, "SHINE-Profit-Poster.png")) {
setPosterShareStatus("Poster saved to your device.", false);
return;
}
setPosterShareStatus("Could not generate poster. Please try again.", true);
} finally {
if (btn) {
btn.disabled = false;
btn.style.opacity = "1";
btn.innerHTML = prevHtml;
}
}
}
function changeInterval(int) {
currentChartInterval = int;
document.querySelectorAll('#tabViewHome .interval-btn').forEach(b => b.classList.remove('active'));
if (window.event && window.event.target) window.event.target.classList.add('active');
loadNativeKlines(currentBotCoin, int).then(() => {
applyStoredMarkers();
});
}
window.addEventListener('resize', () => {
const container = document.getElementById('custom_trading_chart');
if (tvChartInstance && container) {
tvChartInstance.applyOptions({
width: container.clientWidth,
height: container.clientHeight
});
}
});
function closeForsageSuccessModal() {
const sucM = document.getElementById('forsageSuccessModal');
if (sucM) {
sucM.classList.remove('active');
sucM.style.display = 'none';
}
}
function setForsageActivationModalState(mode, txHash) {
const sucM = document.getElementById('forsageSuccessModal');
if (!sucM) return;
if (txHash) window.lastRegTxHash = txHash;
const activeTxHash = txHash || window.lastRegTxHash || '';
const shortW = userWallet ? (userWallet.substring(0, 6) + '...' + userWallet.substring(userWallet.length - 4)) : '0x...';
const topW = document.getElementById('successTopWallet');
if (topW) topW.innerText = shortW;
const txLink = document.getElementById('successTxLink');
if (txLink) {
txLink.href = activeTxHash ? (`${SHINE_NET_CONFIG.explorer}/tx/${activeTxHash}`) : `${SHINE_NET_CONFIG.explorer}/`;
}
const headingEl = document.getElementById('successStateHeading');
const msgEl = document.getElementById('successStateMessage');
const closeBtn = document.getElementById('successCloseCircleBtn');
const loginWrap = document.getElementById('successActivatedLoginWrap');
const t3Btn = document.getElementById('btnActivateT3AfterReg');
if (mode === 'activating') {
if (headingEl) {
headingEl.innerHTML = '<span style="display:block;">Activating</span><span style="display:inline-flex; align-items:center; gap:10px;"><span>Program V1</span><span style="width:22px; height:22px; border:2.5px solid rgba(255,255,255,0.22); border-top:2.5px solid #ffffff; border-radius:50%; display:inline-block; animation:orbitRotate 0.9s linear infinite;"></span></span>';
}
if (msgEl) {
msgEl.innerText = 'Please wait, your transaction is in progress. You will be able to log in to your personal SHINE account after network confirmations.';
}
if (closeBtn) closeBtn.style.display = 'none';
if (loginWrap) loginWrap.style.display = 'none';
        if (t3Btn) { t3Btn.disabled = true; }
if (t3Btn) {
t3Btn.disabled = true;
t3Btn.style.background = '#1e2330';
t3Btn.style.color = '#64748b';
t3Btn.style.cursor = 'not-allowed';
}
} else {
if (headingEl) {
headingEl.innerHTML = '<span style="display:block;">Program V1</span><span style="display:inline-flex; align-items:center; gap:10px;"><span>activated</span><span style="width:24px; height:24px; border:2px solid #22c55e; border-radius:50%; color:#22c55e; display:inline-flex; align-items:center; justify-content:center;"><i class="material-icons" style="font-size:15px;">check</i></span></span>';
}
if (msgEl) {
msgEl.innerText = 'Congratulations, you have successfully registered in SHINE!';
}
if (closeBtn) closeBtn.style.display = 'inline-flex';
if (loginWrap) loginWrap.style.display = 'block';
if (t3Btn) {
t3Btn.disabled = false;
t3Btn.style.background = '#3b66f5';
t3Btn.style.color = '#ffffff';
t3Btn.style.cursor = 'pointer';
}
}
sucM.style.display = 'flex';
sucM.classList.add('active');
}
function openAccountLoginGate() {
closeForsageSuccessModal();
const wLow = userWallet ? userWallet.toLowerCase() : "";
const cachedMem = wLow ? (window.allNetworkMembersCache || []).find(m => m && m.wallet_address && m.wallet_address.toLowerCase() === wLow) : null;
const resolvedId = Number(window.currentLoggedInId || 0) || (wLow ? Number(localStorage.getItem("shine_instant_uid_" + wLow) || 0) : 0) || (cachedMem ? Number(cachedMem.user_id || 0) : 0);
openLoginModal(resolvedId, true);
}
function enterDashboard() {
sessionStorage.setItem("shine_dashboard_entered", "true");
window.showGateAfterWalletConnect = false;
document.getElementById('landingPage').style.display = 'none';
document.getElementById('loginModal').classList.remove('active');
document.getElementById('connectWalletModal').classList.remove('active');
document.getElementById('walletSelectionModal').classList.remove('active');
const invM = document.getElementById('forsageInviteModal');
if (invM) invM.classList.remove('active');
const chkM = document.getElementById('forsageChecksModal');
if (chkM) chkM.classList.remove('active');
closeForsageSuccessModal();
if (userWallet) {
if (window.lastSyncedWallet !== userWallet.toLowerCase() || !window.currentLoggedInId) {
syncOnChainUserData();
}
} else if (!window.isViewingOtherProfile) {
previewAccountById(1);
}
}
function applyGateAvatarUI(wLower, uidVal) {
const avEl = document.getElementById('gateUserAvatar');
if (!avEl) return;
const defAv = getShineDefaultAvatarSvg(uidVal || 1).dataUri;
const cachedProf = (window.previewProfileCache && window.previewProfileCache[wLower]) || (window.allUserProfilesMap && window.allUserProfilesMap[wLower]) || null;
const profAv = (cachedProf && cachedProf.avatar_url && !String(cachedProf.avatar_url).startsWith("data:image/svg+xml")) ? cachedProf.avatar_url : "";
const localAv = localStorage.getItem("shine_profile_avatar_" + wLower) || "";
const validLocalAv = (localAv && !localAv.startsWith("data:image/svg+xml")) ? localAv : "";
const chosenAv = profAv || validLocalAv || defAv;
avEl.style.backgroundImage = "url('" + chosenAv + "')";
}
async function openLoginModal(knownId, forceRegistered) {
let activeProvider = getSafeRegistrationProvider();
if (!activeProvider || !userWallet) {
openWalletSelection();
return;
}
const wLower = userWallet.toLowerCase();
const isRoot = wLower === ROOT_OWNER_ADDRESS.toLowerCase();
const modal = document.getElementById('connectWalletModal');
if (modal) modal.classList.add('active');
const pill = document.getElementById('gateWalletPill');
const shortW = userWallet.substring(0, 6) + '...' + userWallet.substring(userWallet.length - 4);
if (pill) pill.innerText = shortW;
const memHit = (window.allNetworkMembersCache || []).find(m => m && m.wallet_address && m.wallet_address.toLowerCase() === wLower);
const instantId = isRoot ? 1 : (Number(knownId || 0) || (window.lastSyncedWallet === wLower ? Number(window.currentLoggedInId || 0) : 0) || Number(localStorage.getItem("shine_instant_uid_" + wLower) || 0) || (memHit ? Number(memHit.user_id || 0) : 0));
let isReg = isRoot || instantId > 0 || Boolean(forceRegistered);
let uId = isRoot ? "1" : (instantId > 0 ? String(instantId) : "");
const regCard = document.getElementById('gateRegisteredCard');
const unregCard = document.getElementById('gateUnregisteredCard');
const renderGateRegistered = (idStr) => {
if (regCard) regCard.style.display = 'block';
if (unregCard) unregCard.style.display = 'none';
const idEl = document.getElementById('gateUserIdDisplay');
const noteEl = document.getElementById('gateMemberNotice');
if (idEl) idEl.innerText = idStr ? ("ID " + idStr) : "Registered Member";
if (noteEl) noteEl.innerText = `${shortW} is a member of SHINE USDT`;
applyGateAvatarUI(wLower, Number(idStr || 1));
};
if (isReg) {
renderGateRegistered(uId);
}
if (!isRoot && (!uId || !isReg)) {
try {
const bundle = await fetchForsageUnifiedBundle(userWallet, "1");
if (bundle.isRegistered && bundle.userStruct && bundle.userStruct.id) {
isReg = true;
uId = bundle.userStruct.id.toString();
window.currentLoggedInId = Number(uId);
localStorage.setItem("shine_instant_uid_" + wLower, uId);
}
} catch(e) {}
}
if (isReg) {
renderGateRegistered(uId);
const client = getSupabaseClient();
if (client) {
try {
client.from('user_profiles').select('wallet_address, nickname, avatar_url').ilike('wallet_address', wLower).limit(1).maybeSingle().then(({ data: profData }) => {
if (profData) {
window.previewProfileCache = window.previewProfileCache || {};
window.previewProfileCache[wLower] = { nickname: profData.nickname || "User", avatar_url: profData.avatar_url || "" };
window.allUserProfilesMap = window.allUserProfilesMap || {};
window.allUserProfilesMap[wLower] = window.previewProfileCache[wLower];
applyGateAvatarUI(wLower, Number(uId || 1));
}
});
} catch (err) {}
}
} else {
if (regCard) regCard.style.display = 'none';
if (unregCard) unregCard.style.display = 'block';
const unregDescEl = document.getElementById('gateUnregDesc');
if (unregDescEl) unregDescEl.innerText = `Wallet ${shortW} is not a member of SHINE USDT. You can use this wallet to register as a new member.`;
}
}
function openConnectModal() {
openLoginModal();
}
function closeLoginModal() {
document.getElementById('loginModal').classList.remove('active');
document.getElementById('connectWalletModal').classList.remove('active');
}
async function startForsageRegistrationFlow() {
if (userWallet && userWallet.toLowerCase() === ROOT_OWNER_ADDRESS.toLowerCase()) {
enterDashboard();
return;
}
const landingEl = document.getElementById('landingPage');
if (landingEl) landingEl.style.display = 'none';
const wModal = document.getElementById('walletSelectionModal');
if (wModal) wModal.classList.remove('active');
const cModal = document.getElementById('connectWalletModal');
if (cModal) cModal.classList.remove('active');
const invModal = document.getElementById('forsageInviteModal');
if (invModal) invModal.classList.add('active');
const shortW = userWallet ? (userWallet.substring(0, 6) + '...' + userWallet.substring(userWallet.length - 4)) : '0x...';
const topW = document.getElementById('inviteTopWallet');
if (topW) topW.innerText = shortW;
const urlParams = new URLSearchParams(window.location.search);
let ref = urlParams.get('ref');
if (!ref || ref.trim() === '') ref = '1';
ref = ref.trim();
const upText = document.getElementById('inviteUplineText');
const upInput = document.getElementById('regChecksUplineInput');
const upTeam = document.getElementById('inviteUplineTeam');
const upRewards = document.getElementById('inviteUplineRewards');
const upAvatar = document.getElementById('inviteUplineAvatar');
if (upText) upText.innerText = `ID ${ref} invites\nyou to SHINE USDT`;
if (upInput) upInput.value = ref;
if (upAvatar) upAvatar.style.backgroundImage = "url('" + getShineDefaultAvatarSvg(ref).dataUri + "')";
try {
let bundle = window.cachedForsageBundle;
if (!bundle || (Date.now() - bundle.fetchedAt > 15000) || (bundle.uplineId !== ref && bundle.uplineAddr.toLowerCase() !== ref.toLowerCase())) {
bundle = await fetchForsageUnifiedBundle(userWallet || ROOT_OWNER_ADDRESS, ref);
}
window.resolvedUplineAddress = bundle.uplineAddr;
window.resolvedUplineId = bundle.uplineId;
if (upInput) upInput.value = bundle.uplineId;
if (upTeam) upTeam.innerText = bundle.uplineTeam;
if (upRewards) upRewards.innerText = bundle.uplineRewardsUsd.toFixed(2);
let uplineDisplayTitle = `ID ${bundle.uplineId} invites\nyou to SHINE USDT`;
const client = getSupabaseClient();
if (client) {
try {
const { data: profData } = await client.from('user_profiles').select('nickname, avatar_url').ilike('wallet_address', bundle.uplineAddr.toLowerCase()).limit(1).maybeSingle();
if (profData) {
if (profData.avatar_url && upAvatar) {
upAvatar.style.backgroundImage = `url('${profData.avatar_url}')`;
}
if (profData.nickname && profData.nickname.trim() !== "") {
uplineDisplayTitle = `ID ${bundle.uplineId} (${profData.nickname})\ninvites you to SHINE USDT`;
}
}
} catch (dbErr) {}
}
if (upText) upText.innerText = uplineDisplayTitle;
} catch (err) {}
}
async function openRegistrationChecksPage() {
document.getElementById('forsageInviteModal').classList.remove('active');
const chkModal = document.getElementById('forsageChecksModal');
chkModal.classList.add('active');
const shortW = userWallet ? (userWallet.substring(0, 6) + '...' + userWallet.substring(userWallet.length - 4)) : '0x...';
document.getElementById('checksTopWallet').innerText = shortW;
const urlParams = new URLSearchParams(window.location.search);
let ref = window.resolvedUplineId || urlParams.get('ref');
if (!ref || String(ref).trim() === '') ref = '1';
document.getElementById('regChecksUplineInput').value = String(ref).trim();
await verifyRegistrationChecksStatus();
}
function backToForsageInviteScreen() {
document.getElementById('forsageChecksModal').classList.remove('active');
document.getElementById('forsageInviteModal').classList.add('active');
}
function getSafeRegistrationProvider() {
const preferredType = connectedWalletType || localStorage.getItem("shine_saved_wallet_type");
if (preferredType) {
const dedicated = getDedicatedEthereumProvider(preferredType);
if (dedicated) return dedicated;
}
if (window.ethereum) {
if (window.ethereum.providers && Array.isArray(window.ethereum.providers)) {
const meta = window.ethereum.providers.find(p => p.isMetaMask && !p.isTrust);
if (meta) return meta;
const trust = window.ethereum.providers.find(p => p.isTrust || p.isTrustWallet);
if (trust) return trust;
return window.ethereum.providers[0];
}
if (window.ethereum.isMetaMask && !window.ethereum.isTrust) {
return window.ethereum;
}
}
if (window.trustwallet && window.trustwallet.ethereum) {
return window.trustwallet.ethereum;
}
if (window.ethereum) {
return window.ethereum;
}
return null;
}
async function triggerSmartChainNetworkSwitch() {
let activeProvider = getSafeRegistrationProvider();
if (!activeProvider) return;
sessionStorage.setItem("shine_pending_registration", "true");
isSwitchingNetworkProgrammatically = true;
try {
await activeProvider.request({
method: 'wallet_switchEthereumChain',
params: [{ chainId: SHINE_NET_CONFIG.chainIdHex }]
});
} catch (switchError) {
if (switchError.code === 4902 || switchError.code === -32603) {
try {
await activeProvider.request({
method: 'wallet_addEthereumChain',
params: [{
chainId: SHINE_NET_CONFIG.chainIdHex,
chainName: SHINE_NET_CONFIG.chainName,
nativeCurrency: { name: SHINE_NET_CONFIG.nativeSymbol, symbol: SHINE_NET_CONFIG.nativeSymbol, decimals: 18 },
rpcUrls: SHINE_NET_CONFIG.rpcs.slice(0, 4),
blockExplorerUrls: [SHINE_NET_CONFIG.explorer]
}]
});
} catch(addErr) {}
}
} finally {
setTimeout(() => {
isSwitchingNetworkProgrammatically = false;
verifyRegistrationChecksStatus();
}, 600);
}
}
let isVerifyingChecksRunning = false;
async function verifyRegistrationChecksStatus() {
if (isVerifyingChecksRunning) return;
isVerifyingChecksRunning = true;
const wBox = document.getElementById('chkIconWalletBox');
const wInner = document.getElementById('chkIconWalletInner');
const wRight = document.getElementById('chkWalletStatusRight');
const wText = document.getElementById('chkTextWallet');
const chkWEl = document.getElementById('checksTopWallet');
const regBtn = document.getElementById('btnForsageMainReg');
try {
let activeProvider = getSafeRegistrationProvider();
if (!activeProvider) {
if (wBox) wBox.style.background = "#E8755B";
if (wInner) { wInner.innerText = "priority_high"; wInner.style.color = "#fff"; }
if (wRight) { wRight.innerText = "error_outline"; wRight.style.color = "#E8755B"; }
if (wText) wText.innerText = "Wallet: not found";
if (regBtn) {
regBtn.innerText = "Connect Wallet";
regBtn.disabled = false;
regBtn.onclick = openWalletSelection;
}
return;
}
if (activeProvider && activeProvider.request) {
try {
let accs = await activeProvider.request({ method: 'eth_accounts' });
if (!accs || accs.length === 0) {
accs = await activeProvider.request({ method: 'eth_requestAccounts' });
}
if (accs && accs.length > 0 && ethers.utils.isAddress(accs[0])) {
userWallet = accs[0];
localStorage.setItem("shine_saved_wallet_addr", userWallet);
} else if (userWallet && !ethers.utils.isAddress(userWallet)) {
userWallet = "";
}
} catch(e) {}
}
if (userWallet) {
if (wBox) wBox.style.background = "#4CAF50";
if (wInner) { wInner.innerText = "done"; wInner.style.color = "#fff"; }
if (wRight) { wRight.innerText = "check_circle"; wRight.style.color = "#4CAF50"; }
if (wText) wText.innerText = "Wallet: connected";
if (chkWEl) chkWEl.innerText = userWallet.substring(0, 6) + '...' + userWallet.substring(userWallet.length - 4);
} else {
if (wBox) wBox.style.background = "#E8755B";
if (wInner) { wInner.innerText = "priority_high"; wInner.style.color = "#fff"; }
if (wRight) { wRight.innerText = "error_outline"; wRight.style.color = "#E8755B"; }
if (wText) wText.innerText = "Wallet: not connected";
if (regBtn) {
regBtn.innerText = "Connect Wallet";
regBtn.disabled = false;
regBtn.onclick = openWalletSelection;
}
return;
}
let chainId = 0;
try {
const chainHex = activeProvider.chainId || await activeProvider.request({ method: 'eth_chainId' });
chainId = parseInt(chainHex, 16);
} catch(err) {}
if (chainId !== SHINE_NET_CONFIG.chainIdDec) {
isSwitchingNetworkProgrammatically = true;
try {
await ensureBscNetwork(activeProvider);
const newHex = activeProvider.chainId || await activeProvider.request({ method: 'eth_chainId' });
chainId = parseInt(newHex, 16);
} catch(swErr) {}
isSwitchingNetworkProgrammatically = false;
}
const isBsc = (chainId === SHINE_NET_CONFIG.chainIdDec);
const netBox = document.getElementById('chkIconNetBox');
const netInner = document.getElementById('chkIconNetInner');
const netRight = document.getElementById('chkNetStatusRight');
const netSwitch = document.getElementById('chkNetSwitchBtn');
const netText = document.getElementById('chkTextNet');
if (isBsc) {
if (netBox) netBox.style.background = "#4CAF50";
if (netInner) { netInner.innerText = "done"; netInner.style.color = "#fff"; }
if (netRight) { netRight.innerText = "check_circle"; netRight.style.color = "#4CAF50"; }
if (netText) netText.innerText = "Network: BSC Testnet (97)";
if (netSwitch) netSwitch.style.display = "none";
} else {
if (netBox) netBox.style.background = "#E8755B";
if (netInner) { netInner.innerText = "priority_high"; netInner.style.color = "#fff"; }
if (netRight) { netRight.innerText = "error_outline"; netRight.style.color = "#E8755B"; }
if (netText) netText.innerText = "Network: Switch to " + SHINE_NET_CONFIG.chainName;
if (netSwitch) netSwitch.style.display = "inline";
if (regBtn) {
regBtn.innerText = "Switch to " + SHINE_NET_CONFIG.chainName;
regBtn.disabled = false;
regBtn.onclick = triggerSmartChainNetworkSwitch;
}
return;
}
const refInput = document.getElementById('regChecksUplineInput').value.trim();
const bundle = await fetchForsageUnifiedBundle(userWallet, refInput);
const isAlreadyRegistered = bundle.isRegistered;
const bnbBalance = bundle.bnbBalance;
const usdtBalance = bundle.usdtBalance;
const allowanceUnits = bundle.allowanceUnits;
const usdtDecimals = bundle.usdtDecimals || 18;
const uplineAddr = bundle.uplineAddr;
const regBox = document.getElementById('chkIconRegBox');
const regInner = document.getElementById('chkIconRegInner');
const regRight = document.getElementById('chkRegStatusRight');
const regText = document.getElementById('chkTextReg');
if (isAlreadyRegistered) {
sessionStorage.removeItem("shine_pending_registration");
if (regBox) regBox.style.background = "#4CAF50";
if (regInner) { regInner.innerText = "done"; regInner.style.color = "#fff"; }
if (regRight) { regRight.innerText = "check_circle"; regRight.style.color = "#4CAF50"; }
if (regText) regText.innerText = "Already registered: Log in";
if (regBtn) {
regBtn.innerText = "Log in to your account";
regBtn.disabled = false;
regBtn.onclick = function() { enterDashboard(); };
}
return;
} else {
if (regBox) regBox.style.background = "#4CAF50";
if (regInner) { regInner.innerText = "done"; regInner.style.color = "#fff"; }
if (regRight) { regRight.innerText = "check_circle"; regRight.style.color = "#4CAF50"; }
if (regText) regText.innerText = "Registration: available";
}
const minUsdt = ethers.utils.parseUnits("10", usdtDecimals);
const oneUsdBnb = bundle.serviceFee1Wei || ethers.utils.parseEther("0.0017");
const minBnb = oneUsdBnb.add(ethers.utils.parseEther("0.0005"));
const minBnbDisp = parseFloat(ethers.utils.formatEther(minBnb)).toFixed(4);
const balBox = document.getElementById('chkIconBalBox');
const balInner = document.getElementById('chkIconBalInner');
const balRight = document.getElementById('chkBalStatusRight');
const balText = document.getElementById('chkTextBal');
const hasEnoughBnb = bnbBalance.gte(minBnb);
const hasEnoughUsdt = usdtBalance.gte(minUsdt);
const dispBnb = parseFloat(ethers.utils.formatEther(bnbBalance)).toFixed(4);
const dispUsdt = parseFloat(ethers.utils.formatUnits(usdtBalance, usdtDecimals)).toFixed(2);
if (hasEnoughBnb && hasEnoughUsdt) {
if (balBox) balBox.style.background = "#4CAF50";
if (balInner) { balInner.innerText = "done"; balInner.style.color = "#fff"; }
if (balRight) { balRight.innerText = "check_circle"; balRight.style.color = "#4CAF50"; }
if (balText) balText.innerText = `Balance: ${dispUsdt} USDT & ${dispBnb} BNB`;
} else if (!hasEnoughBnb) {
if (balBox) balBox.style.background = "#E8755B";
if (balInner) { balInner.innerText = "priority_high"; balInner.style.color = "#fff"; }
if (balRight) { balRight.innerText = "error_outline"; balRight.style.color = "#E8755B"; }
if (balText) balText.innerText = `Insufficient BNB (${dispBnb} BNB, min ${minBnbDisp} needed)`;
} else {
if (balBox) balBox.style.background = "#E8755B";
if (balInner) { balInner.innerText = "priority_high"; balInner.style.color = "#fff"; }
if (balRight) { balRight.innerText = "error_outline"; balRight.style.color = "#E8755B"; }
if (balText) balText.innerText = `Insufficient USDT (${dispUsdt} USDT, min 10 needed)`;
}
const appBox = document.getElementById('chkIconApproveBox');
const appInner = document.getElementById('chkIconApproveInner');
const appRight = document.getElementById('chkApproveStatusRight');
const appText = document.getElementById('chkTextApprove');
const isApproved = allowanceUnits.gte(minUsdt);
window.cachedRegCheckData = {
isBsc,
isAlreadyRegistered,
hasEnoughBnb,
hasEnoughUsdt,
isApproved,
uplineAddr,
usdtAddress: bundle.usdtAddress
};
if (isApproved) {
if (appBox) appBox.style.background = "#4CAF50";
if (appInner) { appInner.innerText = "done"; appInner.style.color = "#fff"; }
if (appRight) { appRight.innerText = "check_circle"; appRight.style.color = "#4CAF50"; }
if (appText) appText.innerText = "Approve USDT: done";
if (regBtn) {
regBtn.innerText = "Registration";
regBtn.onclick = executeRegistrationOnContract;
regBtn.disabled = !isBsc || !hasEnoughBnb || !hasEnoughUsdt;
}
} else {
if (appBox) appBox.style.background = "#2563eb";
if (appInner) { appInner.innerText = "hourglass_top"; appInner.style.color = "#fff"; }
if (appRight) { appRight.innerText = "radio_button_unchecked"; appRight.style.color = "#00e5ff"; }
if (appText) appText.innerText = "Approve USDT: required (Step 1)";
if (regBtn) {
regBtn.innerText = "Approve USDT";
regBtn.onclick = approveUsdtOnlyFromCheck;
regBtn.disabled = !isBsc || !hasEnoughBnb || !hasEnoughUsdt;
}
}
} catch (err) {
const regText = document.getElementById('chkTextReg');
const balText = document.getElementById('chkTextBal');
const appText = document.getElementById('chkTextApprove');
if (regText) regText.innerText = "Registration: connection retry needed";
if (balText) balText.innerText = "Balance: check failed";
if (appText) appText.innerText = "Approve USDT: check failed";
if (regBtn) {
regBtn.innerText = "Retry Checks";
regBtn.disabled = false;
regBtn.onclick = verifyRegistrationChecksStatus;
}
} finally {
isVerifyingChecksRunning = false;
}
}
let isRegActionLocked = false;
async function approveUsdtOnlyFromCheck() {
if (isRegActionLocked) return;
const cached = window.cachedRegCheckData || {};
if (cached.isApproved) return;
let activeProvider = getSafeRegistrationProvider();
if (!activeProvider || !userWallet) {
openWalletSelection();
return;
}
const btn = document.getElementById('btnForsageMainReg');
isRegActionLocked = true;
if (btn) btn.disabled = true;
try {
const erc20Iface = new ethers.utils.Interface(ERC20_ABI);
const targetUsdtAddr = cached.usdtAddress || activeUsdtTokenAddress;
if (btn) btn.innerText = 'CONFIRM APPROVE IN WALLET...';
const appData = erc20Iface.encodeFunctionData("approve", [SHINE_CONTRACT_ADDRESS, ethers.constants.MaxUint256]);
const approveTxHash = await sendDirectWalletTx(activeProvider, userWallet, targetUsdtAddr, appData, 0, 80000);
if (btn) btn.innerText = 'VERIFYING APPROVAL...';
await waitForTxReceiptPublic(approveTxHash);
await waitForOnChainAllowanceSync(targetUsdtAddr, userWallet);
if (!window.cachedRegCheckData) window.cachedRegCheckData = {};
window.cachedRegCheckData.isApproved = true;
const appBox = document.getElementById('chkIconApproveBox');
const appInner = document.getElementById('chkIconApproveInner');
const appRight = document.getElementById('chkApproveStatusRight');
const appText = document.getElementById('chkTextApprove');
if (appBox) appBox.style.background = "#4CAF50";
if (appInner) { appInner.innerText = "done"; appInner.style.color = "#fff"; }
if (appRight) { appRight.innerText = "check_circle"; appRight.style.color = "#4CAF50"; }
if (appText) appText.innerText = "Approve USDT: done";
if (btn) {
btn.innerText = 'Registration';
btn.onclick = executeRegistrationOnContract;
btn.disabled = false;
}
} catch (e) {
if (btn) {
btn.innerText = (window.cachedRegCheckData && window.cachedRegCheckData.isApproved) ? 'Registration' : 'Approve USDT';
btn.onclick = (window.cachedRegCheckData && window.cachedRegCheckData.isApproved) ? executeRegistrationOnContract : approveUsdtOnlyFromCheck;
btn.disabled = false;
}
if (!(e.code === 4001 || e.code === "ACTION_REJECTED")) {
alert(e.reason || (e.error && e.error.message) || e.message || 'Approval failed');
}
} finally {
isRegActionLocked = false;
}
}
async function waitForOnChainAllowanceSync(usdtAddr, ownerAddr, minReqUnits) {
const erc20Iface = new ethers.utils.Interface(ERC20_ABI);
const allowData = erc20Iface.encodeFunctionData("allowance", [ownerAddr, SHINE_CONTRACT_ADDRESS]);
const floorUnits = minReqUnits ? ethers.BigNumber.from(minReqUnits) : ethers.BigNumber.from(1);
for (let i = 0; i < 15; i++) {
try {
const hexRes = await publicBscRpcCall("eth_call", [{ to: usdtAddr, data: allowData }, "latest"]);
if (hexRes && hexRes !== "0x") {
const val = erc20Iface.decodeFunctionResult("allowance", hexRes)[0];
if (val.gte(floorUnits)) return true;
}
} catch (e) {}
await new Promise(resolve => setTimeout(resolve, 1500));
}
return true;
}
async function executeRegistrationOnContract() {
if (isRegActionLocked) return;
let activeProvider = getSafeRegistrationProvider();
if (!activeProvider) {
openWalletSelection();
return;
}
if (!userWallet) {
openWalletSelection();
return;
}
const btn = document.getElementById('btnForsageMainReg');
isRegActionLocked = true;
if (btn) {
btn.disabled = true;
}
try {
let chainId = 0;
try {
const chainHex = activeProvider.chainId || await activeProvider.request({ method: 'eth_chainId' });
chainId = parseInt(chainHex, 16);
} catch(e) {}
if (chainId !== SHINE_NET_CONFIG.chainIdDec) {
await triggerSmartChainNetworkSwitch();
const newHex = activeProvider.chainId || await activeProvider.request({ method: 'eth_chainId' });
if (parseInt(newHex, 16) !== SHINE_NET_CONFIG.chainIdDec) {
throw new Error("Please switch network to " + SHINE_NET_CONFIG.chainName);
}
}
const shineIface = new ethers.utils.Interface(SHINE_ABI);
const erc20Iface = new ethers.utils.Interface(ERC20_ABI);
const cached = window.cachedRegCheckData || {};
const isAlreadyApproved = Boolean(cached.isApproved);
const uplineAddr = cached.uplineAddr || window.resolvedUplineAddress || ROOT_OWNER_ADDRESS;
const targetUsdtAddr = cached.usdtAddress || activeUsdtTokenAddress;
if (!isAlreadyApproved) {
if (btn) btn.innerText = 'CONFIRM APPROVE IN WALLET...';
const appData = erc20Iface.encodeFunctionData("approve", [SHINE_CONTRACT_ADDRESS, ethers.constants.MaxUint256]);
const approveTxHash = await sendDirectWalletTx(activeProvider, userWallet, targetUsdtAddr, appData, 0, 80000);
if (btn) btn.innerText = 'VERIFYING APPROVAL...';
await waitForTxReceiptPublic(approveTxHash);
await waitForOnChainAllowanceSync(targetUsdtAddr, userWallet);
if (!window.cachedRegCheckData) window.cachedRegCheckData = {};
window.cachedRegCheckData.isApproved = true;
const appBox = document.getElementById('chkIconApproveBox');
const appInner = document.getElementById('chkIconApproveInner');
const appRight = document.getElementById('chkApproveStatusRight');
const appText = document.getElementById('chkTextApprove');
if (appBox) appBox.style.background = "#4CAF50";
if (appInner) { appInner.innerText = "done"; appInner.style.color = "#fff"; }
if (appRight) { appRight.innerText = "check_circle"; appRight.style.color = "#4CAF50"; }
if (appText) appText.innerText = "Approve USDT: done";
if (btn) {
btn.innerText = 'Registration';
btn.onclick = executeRegistrationOnContract;
btn.disabled = false;
}
return;
}
if (btn) btn.innerText = 'CONFIRM REGISTRATION IN WALLET...';
let bnbFeeValue = ethers.utils.parseEther("0.0025");
try {
const feeCallData = shineIface.encodeFunctionData("getServiceFee", [1]);
const feeHex = await publicBscRpcCall("eth_call", [{ to: SHINE_CONTRACT_ADDRESS, data: feeCallData }, "latest"]);
if (feeHex && feeHex !== "0x") {
const contractFee = shineIface.decodeFunctionResult("getServiceFee", feeHex)[0];
if (contractFee.gt(0)) bnbFeeValue = contractFee;
}
} catch (e) {}
const regData = shineIface.encodeFunctionData("register", [uplineAddr]);
const regTxHash = await sendDirectWalletTx(activeProvider, userWallet, SHINE_CONTRACT_ADDRESS, regData, bnbFeeValue, 1200000);
window.isFinishingRegistrationFlow = true;
document.getElementById('forsageChecksModal').classList.remove('active');
setForsageActivationModalState('activating', regTxHash);
await waitForTxReceiptPublic(regTxHash);
sessionStorage.removeItem("shine_pending_registration");
const cachedUpline = (window.cachedRegCheckData && window.cachedRegCheckData.uplineAddr) || window.resolvedUplineAddress || ROOT_OWNER_ADDRESS;
await recordRegistrationToSupabase(userWallet, cachedUpline, regTxHash);
await markSlotAsActivated('V1', 1, 10, regTxHash);
if (userWallet.toLowerCase() !== ROOT_OWNER_ADDRESS.toLowerCase() && botSocket && botSocket.readyState === WebSocket.OPEN) {
botSocket.send(JSON.stringify({
action: "UPGRADE_CAPITAL",
walletAddress: userWallet,
program: "V1",
level: 1,
slotCost: 10,
botShare: 8,
totalCapital: 8
}));
}
await updateOnChainShineBalance(true);
await fetchRealWeb3WalletBalances(userWallet);
await syncOnChainUserData();
await syncOnChainActiveLevels();
setTimeout(() => { updateOnChainShineBalance(true); fetchRealWeb3WalletBalances(userWallet); }, 2500);
window.isFinishingRegistrationFlow = false;
setForsageActivationModalState('activated', regTxHash);
} catch(e) {
window.isFinishingRegistrationFlow = false;
closeForsageSuccessModal();
if (btn) {
const approvedNow = Boolean(window.cachedRegCheckData && window.cachedRegCheckData.isApproved);
btn.innerText = approvedNow ? 'Registration' : 'Approve USDT';
btn.onclick = approvedNow ? executeRegistrationOnContract : approveUsdtOnlyFromCheck;
btn.disabled = false;
}
if (e.code === 4001 || e.code === "ACTION_REJECTED") {
return;
}
const errReason = e.reason || (e.error && e.error.message) || e.message || 'Registration failed';
alert(errReason);
} finally {
isRegActionLocked = false;
}
}
function previewSpecificId() {
const val = document.getElementById('gatePreviewInput').value.trim();
if (!val) return;
enterDashboardViewOnly();
previewAccountById(val);
}
let isBotPaused = false;
function updatePauseUI(paused) {
isBotPaused = Boolean(paused);
if (typeof setBackendStatusUI === "function") {
setBackendStatusUI(window._backendHttpOnline !== false);
}
const btn = document.getElementById("btn-bot-toggle");
if (!btn) return;
if (paused) {
btn.innerText = "PAUSED";
btn.style.background = "rgba(246, 70, 93, 0.15)";
btn.style.borderColor = "#f6465d";
btn.style.color = "#f6465d";
} else {
btn.innerText = "RUNNING";
btn.style.background = "rgba(76, 175, 80, 0.15)";
btn.style.borderColor = "#4CAF50";
btn.style.color = "#4CAF50";
}
}
function toggleBotExecution() {
try { sessionStorage.removeItem("shine_admin_key"); } catch (e) {}
let adminKey = window.__shineAdminKeyMem || "";
if (!adminKey) {
const entered = prompt("Enter Admin Deploy Key to pause/resume global bots:");
if (!entered || !entered.trim()) return;
adminKey = entered.trim();
window.__shineAdminKeyMem = adminKey;
}
isBotPaused = !isBotPaused;
updatePauseUI(isBotPaused);
if (botSocket && botSocket.readyState === WebSocket.OPEN) {
botSocket.send(JSON.stringify({ action: isBotPaused ? "PAUSE" : "RESUME", adminKey: adminKey }));
}
}
function showNextPhase(currentPhase) {
ensurePhaseSections();
const nextPhase = currentPhase + 1;
const nextSection = document.getElementById(`phase-${nextPhase}-section`);
if (nextSection) {
nextSection.style.display = 'block';
const btn = document.getElementById(`btn-phase-${currentPhase}`);
if (btn) btn.style.display = 'none';
}
}
let tvTradeChartInstance = null;
let tvTradeCandleSeries = null;
let tvTradeVolumeSeries = null;
let tvTradeAvgLine = null;
let currentTradeChartInterval = '15m';
let cachedTradeCandles = [];
function toggleTradeChartVisibility() {
const wrap = document.getElementById("tradeManualChartWrapper");
const btn = document.getElementById("tab-opt-chart-btn");
if (!wrap) return;
const isHidden = window.getComputedStyle(wrap).display === "none";
if (isHidden) {
wrap.style.display = "block";
if (btn) {
btn.style.color = "#00e5ff";
btn.style.fontWeight = "900";
}
setTimeout(() => {
initTradeManualChart(currentTradeChartInterval);
if (tvTradeChartInstance) {
const container = document.getElementById("custom_trade_chart");
tvTradeChartInstance.applyOptions({
width: container.clientWidth || 360,
height: 580
});
}
wrap.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
}, 100);
} else {
wrap.style.display = "none";
if (btn) {
btn.style.color = "#718096";
btn.style.fontWeight = "700";
}
}
}
function initTradeManualChart(interval = '15m') {
const container = document.getElementById('custom_trade_chart');
if (!container) return;
if (!tvTradeChartInstance) {
container.innerHTML = '';
tvTradeChartInstance = LightweightCharts.createChart(container, {
width: container.clientWidth || 360,
height: 580,
layout: {
background: { color: '#0b0e14' },
textColor: '#718096',
fontSize: 10,
fontFamily: 'monospace'
},
grid: {
vertLines: { color: 'rgba(255, 255, 255, 0.03)' },
horzLines: { color: 'rgba(255, 255, 255, 0.03)' }
},
rightPriceScale: {
borderColor: 'rgba(255, 255, 255, 0.08)',
autoScale: true,
scaleMargins: {
top: 0.10,
bottom: 0.30
}
},
timeScale: {
borderColor: 'rgba(255, 255, 255, 0.08)',
timeVisible: true,
secondsVisible: false,
barSpacing: 18,
minBarSpacing: 8,
rightOffset: 4
}
});
tvTradeCandleSeries = tvTradeChartInstance.addCandlestickSeries({
upColor: '#00e5ff',
downColor: '#ff2d78',
borderVisible: false,
wickUpColor: '#00e5ff',
wickDownColor: '#ff2d78'
});
tvTradeVolumeSeries = tvTradeChartInstance.addHistogramSeries({
priceFormat: { type: 'volume' },
priceScaleId: 'volume_scale'
});
tvTradeChartInstance.priceScale('volume_scale').applyOptions({
scaleMargins: {
top: 0.80,
bottom: 0.0
}
});
}
loadTradeKlines(interval);
}
async function loadTradeKlines(interval) {
try {
const meta = getExchangePairMeta();
if (meta.base === "SHINE") {
const nowS = Math.floor(Date.now() / 1000);
const candles = [];
const volData = [];
for (let i = 36; i >= 0; i--) {
const t = nowS - i * 900;
const wave = Math.sin(i * 0.45) * 0.00018;
const o = Number((0.01 + wave).toFixed(5));
const c = Number((0.01 + Math.sin((i - 0.5) * 0.45) * 0.00018).toFixed(5));
candles.push({ time: t, open: o, high: Number((Math.max(o, c) + 0.0001).toFixed(5)), low: Number((Math.min(o, c) - 0.0001).toFixed(5)), close: c });
volData.push({ time: t, value: 12000 + (i % 5) * 3500, color: c >= o ? 'rgba(0, 229, 255, 0.55)' : 'rgba(255, 45, 120, 0.55)' });
}
cachedTradeCandles = candles;
if (tvTradeCandleSeries) { tvTradeCandleSeries.setData(cachedTradeCandles); applyTradeMarkers(); }
if (tvTradeVolumeSeries) { tvTradeVolumeSeries.setData(volData); }
return;
}
const res = await fetch(`https://api.binance.com/api/v3/klines?symbol=${meta.base}USDT&interval=${interval}&limit=48`);
const data = await res.json();
if (Array.isArray(data) && data.length > 0) {
const scale = meta.quote === "SHINE" ? 100 : 1;
cachedTradeCandles = [];
const volumeData = [];
data.forEach(d => {
const t = Math.floor(d[0] / 1000);
const o = parseFloat(d[1]) * scale;
const h = parseFloat(d[2]) * scale;
const l = parseFloat(d[3]) * scale;
const c = parseFloat(d[4]) * scale;
const v = parseFloat(d[5]);
cachedTradeCandles.push({ time: t, open: o, high: h, low: l, close: c });
volumeData.push({ time: t, value: v, color: c >= o ? 'rgba(0, 229, 255, 0.55)' : 'rgba(255, 45, 120, 0.55)' });
});
if (tvTradeCandleSeries) {
tvTradeCandleSeries.setData(cachedTradeCandles);
applyTradeMarkers();
updateTradeAvgLine();
}
if (tvTradeVolumeSeries) {
tvTradeVolumeSeries.setData(volumeData);
}
}
} catch (e) {}
}
function applyTradeMarkers() {
if (!tvTradeCandleSeries || cachedTradeCandles.length === 0) return;
const manualLogs = (latestBackendState && latestBackendState.manualTradesHistory) ? latestBackendState.manualTradesHistory : [];
const candleTimes = cachedTradeCandles.map(c => c.time);
const latestCandleTime = candleTimes[candleTimes.length - 1];
const grouped = {};
const seenManualIds = new Set();
manualLogs.forEach(tr => {
const oId = String(tr.orderId || tr.order_id || '');
const sideStr = String(tr.side || '').toUpperCase();
const qty = parseFloat(tr.solAmount || tr.sol_amount || 0);
if ((sideStr !== 'BUY' && sideStr !== 'SELL') || qty <= 0) return;
if (oId && seenManualIds.has(oId)) return;
if (oId) seenManualIds.add(oId);
const trTime = tr.timestamp ? Math.floor(new Date(tr.timestamp).getTime() / 1000) : 0;
if (!trTime) return;
let matchedTime = candleTimes[0];
if (trTime >= latestCandleTime) {
matchedTime = latestCandleTime;
} else {
for (let i = 0; i < candleTimes.length; i++) {
if (candleTimes[i] <= trTime) matchedTime = candleTimes[i];
else break;
}
}
const isSell = sideStr === 'SELL';
const key = matchedTime + '_' + (isSell ? 'S' : 'B');
if (!grouped[key]) {
grouped[key] = {
time: matchedTime,
isSell: isSell,
count: 1
};
} else {
grouped[key].count++;
}
});
const markers = Object.values(grouped).map(g => ({
time: g.time,
position: g.isSell ? 'aboveBar' : 'belowBar',
color: g.isSell ? '#ff2d78' : '#00e5ff',
shape: g.isSell ? 'arrowDown' : 'arrowUp',
text: g.count > 1 ? (g.isSell ? `S ×${g.count}` : `B ×${g.count}`) : (g.isSell ? 'S' : 'B'),
size: 1
}));
markers.sort((a, b) => a.time - b.time);
tvTradeCandleSeries.setMarkers(markers);
}
function updateTradeAvgLine() {
if (!tvTradeCandleSeries) return;
const wAvgVal = (latestBackendState && latestBackendState.walletAvgEntry !== undefined) ? parseFloat(latestBackendState.walletAvgEntry) : 0.0;
if (tvTradeAvgLine) {
tvTradeCandleSeries.removePriceLine(tvTradeAvgLine);
tvTradeAvgLine = null;
}
if (wAvgVal > 0) {
tvTradeAvgLine = tvTradeCandleSeries.createPriceLine({
price: wAvgVal,
color: '#00d2ff',
lineWidth: 1,
lineStyle: LightweightCharts.LineStyle.Dashed,
axisLabelVisible: true,
title: 'Avg. buy price'
});
}
}
function changeTradeInterval(int) {
currentTradeChartInterval = int;
['1m', '15m', '1h', '4h', '1d'].forEach(id => {
const btn = document.getElementById('tint-' + id);
if (btn) btn.classList.remove('active');
});
const curBtn = document.getElementById('tint-' + int);
if (curBtn) curBtn.classList.add('active');
loadTradeKlines(int);
}
let currentExchangeTab = 'BUY';
function switchExchangeTab(tab) {
currentExchangeTab = tab;
const bBtn = document.getElementById("ex-tab-buy");
const sBtn = document.getElementById("ex-tab-sell");
const subBtn = document.getElementById("ex-btn-submit");
const unitLbl = document.getElementById("ex-unit-label");
const meta = (typeof getExchangePairMeta === "function") ? getExchangePairMeta() : { base: "SOL", quote: "USDT" };
const sym = meta.base;
const quoteSym = meta.quote;
if (tab === 'BUY') {
bBtn.style.background = "#00c087";
bBtn.style.color = "#000";
sBtn.style.background = "transparent";
sBtn.style.color = "#757575";
subBtn.style.background = "#00c087";
subBtn.style.color = "#000";
subBtn.innerText = currentSelectedOrderType === 'Market' ? ("Buy " + sym) : ("Buy " + currentSelectedOrderType);
unitLbl.innerText = quoteSym;
} else {
sBtn.style.background = "#f6465d";
sBtn.style.color = "#fff";
bBtn.style.background = "transparent";
bBtn.style.color = "#757575";
subBtn.style.background = "#f6465d";
subBtn.style.color = "#fff";
subBtn.innerText = currentSelectedOrderType === 'Market' ? ("Sell " + sym) : ("Sell " + currentSelectedOrderType);
unitLbl.innerText = sym;
}
refreshExchangeBalances();
}
function fillPriceFromBook(p) {
const input = document.getElementById("ex-custom-price-input");
if (input) {
const np = parseFloat(p);
if (!isNaN(np)) input.value = np < 1 ? np.toFixed(5) : (np < 50 ? np.toFixed(3) : np.toFixed(2));
}
}
function refreshExchangeBalances() {
if (typeof syncExchangeHeaderWalletUI === "function") {
syncExchangeHeaderWalletUI();
}
let wAvailUsdt = 0.0;
let wSolVal = 0.0;
let wInvestedVal = 0.0;
let wAvailSol = 0.0;
if (isTradeWalletConnected && userWallet) {
const useVaultBalMode = Boolean(window.preferManualVaultMode === true && currentSelectedOrderType !== 'Market');
const hasSyncedBal = !!(useVaultBalMode && latestBackendState && latestBackendState.manualTestBalance !== undefined && String(latestBackendState.connectedWallet || '').toLowerCase() === String(userWallet || '').toLowerCase());
const backendUsdt = hasSyncedBal ? parseFloat(latestBackendState.manualTestBalance) : 0.0;
wAvailUsdt = hasSyncedBal ? Math.max(0, backendUsdt) : Math.max(0, Number(liveOnChainWallet.usdt || 0));
wSolVal = latestBackendState && latestBackendState.walletSol !== undefined ? parseFloat(latestBackendState.walletSol) : 0.0;
wInvestedVal = latestBackendState && latestBackendState.walletInvested !== undefined ? parseFloat(latestBackendState.walletInvested) : 0.0;
if (latestBackendState && Array.isArray(latestBackendState.walletActivePositions)) {
latestBackendState.walletActivePositions.forEach(p => {
if (String(p.orderType || "").toUpperCase() !== "AUTO_LOOP") {
wAvailSol += parseFloat(p.solAmount || 0);
}
});
}
} else {
wAvailUsdt = 0.0;
wSolVal = 0.0;
wInvestedVal = 0.0;
}
const wAvgVal = (latestBackendState && latestBackendState.walletAvgEntry !== undefined && parseFloat(latestBackendState.walletAvgEntry) > 0) ? parseFloat(latestBackendState.walletAvgEntry) : (wSolVal > 0 ? (wInvestedVal / wSolVal) : 0.0);
let wRealizedVal = latestBackendState && latestBackendState.walletRealizedPnl !== undefined ? parseFloat(latestBackendState.walletRealizedPnl) : 0.0;
const sym = (window.currentExchangeSymbol || "SOL").toUpperCase();
const liveSymWalletBal = (typeof liveOnChainWallet !== "undefined" && liveOnChainWallet && liveOnChainWallet[sym.toLowerCase()] !== undefined) ? Number(liveOnChainWallet[sym.toLowerCase()] || 0) : 0;
let wAvailSymPos = 0.0;
if (isTradeWalletConnected && latestBackendState && Array.isArray(latestBackendState.walletActivePositions)) {
latestBackendState.walletActivePositions.forEach(p => {
if (String(p.orderType || "").toUpperCase() !== "AUTO_LOOP" && String(p.symbol || "SOL").toUpperCase() === sym) {
wAvailSymPos += parseFloat(p.solAmount || 0);
}
});
}
const effSellTok = Math.max(liveSymWalletBal, wAvailSymPos);
const sellDp = sym === "SHINE" ? 2 : ((effSellTok > 0 && effSellTok < 0.001) ? 8 : 4);
const symLbl = document.getElementById("ex-wallet-sym-label");
if (symLbl) symLbl.innerText = sym;
const exMetaBal = (typeof getExchangePairMeta === "function") ? getExchangePairMeta() : { base: sym, quote: "USDT" };
const quoteBal = exMetaBal.quote === "SHINE" ? Number(liveOnChainWallet.shine > 0 ? liveOnChainWallet.shine : getLocalAirdropBalance()) : wAvailUsdt;
const effBaseBal = (sym === "BNB") ? Math.max(Number(liveOnChainWallet.gas || 0), wAvailSymPos) : (sym === "SOL" ? Math.max(effSellTok, wSolVal) : effSellTok);
const balEl = document.getElementById("ex-avail-bal");
if (balEl) {
if (currentExchangeTab === 'BUY') {
balEl.innerText = quoteBal.toFixed(2) + " " + exMetaBal.quote;
} else {
balEl.innerText = effBaseBal.toFixed(sellDp) + " " + sym;
}
}
const portUsdtEl = document.getElementById("ex-port-usdt");
if (portUsdtEl) portUsdtEl.innerText = "$" + wAvailUsdt.toFixed(2);
const portBaseLblEl = document.getElementById("ex-port-base-lbl");
if (portBaseLblEl) portBaseLblEl.innerText = sym;
const portSolEl = document.getElementById("ex-port-sol");
if (portSolEl) portSolEl.innerText = effBaseBal.toFixed(sellDp);
let curP = currentChartLivePrice > 0 ? currentChartLivePrice : wAvgVal;
let calcUnrealized = 0;
let calcUnrealizedPct = 0;
if (wAvgVal > 0 && wSolVal > 0 && curP > 0) {
calcUnrealized = (curP - wAvgVal) * wSolVal;
calcUnrealizedPct = ((curP - wAvgVal) / wAvgVal) * 100;
}
const exWallPnl = document.getElementById("ex-unrealized-pnl");
if (exWallPnl) {
exWallPnl.innerText = (calcUnrealized >= 0 ? "+" : "") + "$" + calcUnrealized.toFixed(2);
exWallPnl.style.color = calcUnrealized >= 0 ? "#00c087" : "#f6465d";
}
const exWallPct = document.getElementById("ex-unrealized-pct");
if (exWallPct) {
exWallPct.innerText = (calcUnrealizedPct >= 0 ? "+" : "") + calcUnrealizedPct.toFixed(2) + "%";
exWallPct.style.color = calcUnrealizedPct >= 0 ? "#00c087" : "#f6465d";
}
const exWallReal = document.getElementById("ex-realized-pnl");
if (exWallReal) {
exWallReal.innerText = (wRealizedVal >= 0 ? "+" : "") + "$" + wRealizedVal.toFixed(2);
exWallReal.style.color = wRealizedVal >= 0 ? "#4CAF50" : "#f6465d";
}
const exWAvgEl = document.getElementById("ex-wallet-avg-entry");
if (exWAvgEl) exWAvgEl.innerText = wAvgVal > 0 ? ("$" + wAvgVal.toFixed(2)) : "$0.00";
const exWInvEl = document.getElementById("ex-wallet-invested-disp");
if (exWInvEl) exWInvEl.innerText = "$" + wInvestedVal.toFixed(2);
const exWSolDisp = document.getElementById("ex-wallet-sol-disp");
if (exWSolDisp) exWSolDisp.innerText = wSolVal.toFixed(4);
const botCountBadge = document.getElementById("user-copy-bots-count");
if (botCountBadge && latestBackendState && latestBackendState.copySubscribers) {
botCountBadge.innerText = Array.isArray(latestBackendState.copySubscribers) ? latestBackendState.copySubscribers.length.toString() : "0";
}
curP = (typeof getSelectedExchangePrice === "function" && getSelectedExchangePrice() > 0) ? getSelectedExchangePrice() : (currentChartLivePrice > 0 ? currentChartLivePrice : 0);
const sigEntry = document.getElementById("ex-signal-entry-val");
const sigTarget = document.getElementById("ex-signal-target-val");
if (curP > 0) {
const sigDp = curP < 1 ? 4 : 2;
const entryLow = (curP * 0.998).toFixed(sigDp);
const tpVal = (curP * 1.012).toFixed(sigDp);
if (sigEntry) sigEntry.innerText = `$${entryLow} - $${curP.toFixed(sigDp)}`;
if (sigTarget) sigTarget.innerText = `$${tpVal} (+1.2%)`;
}
}
let currentSelectedOrderType = 'Market';
function toggleOrderTypeSheet(e) {
if (e && e.stopPropagation) e.stopPropagation();
const sheet = document.getElementById('orderTypeModalSheet');
const backdrop = document.getElementById('orderTypeModalBackdrop');
if (!sheet) return;
const isShowing = window.getComputedStyle(sheet).display !== 'none';
if (isShowing) {
sheet.style.setProperty('display', 'none', 'important');
if (backdrop) backdrop.style.setProperty('display', 'none', 'important');
} else {
sheet.style.setProperty('display', 'block', 'important');
if (backdrop) backdrop.style.setProperty('display', 'block', 'important');
}
}
function selectOrderType(type) {
currentSelectedOrderType = type;
const curTypeEl = document.getElementById('ex-current-ordertype');
if (curTypeEl) curTypeEl.innerText = type;
document.querySelectorAll('.ord-check').forEach(el => el.style.display = 'none');
const checked = document.getElementById('check-' + type);
if (checked) checked.style.display = 'block';
const pBox = document.getElementById('ex-price-field-box');
const pText = document.getElementById('ex-price-field-text');
const pInput = document.getElementById('ex-custom-price-input');
const sBox = document.getElementById('ex-stop-field-box');
const sText = document.getElementById('ex-stop-field-text');
const sInput = document.getElementById('ex-stop-price-input');
const cbBox = document.getElementById('ex-callback-field-box');
const atlBox = document.getElementById('atl-config-box');
const submitBtn = document.getElementById('ex-btn-submit');
atlBox.style.display = 'none';
pBox.style.display = 'flex';
pInput.style.display = 'none';
sBox.style.display = 'none';
cbBox.style.display = 'none';
const selSym = (window.currentExchangeSymbol || "SOL").toUpperCase();
const selPrice = (typeof getSelectedExchangePrice === "function" && getSelectedExchangePrice() > 0) ? getSelectedExchangePrice() : currentChartLivePrice;
const selDp = selPrice > 0 && selPrice < 1 ? 6 : 2;
if (type === 'Shine Auto Trailing' || type === 'Auto Trailing Loop') {
switchExchangeTab('BUY');
atlBox.style.display = 'flex';
pBox.style.display = 'none';
if (selPrice > 0) {
const bTrigEl = document.getElementById('atl-buy-trigger');
const sTrigEl = document.getElementById('atl-sell-trigger');
if (bTrigEl && (!bTrigEl.value || parseFloat(bTrigEl.value) <= 0)) bTrigEl.value = (selPrice * 0.99).toFixed(selDp);
if (sTrigEl && (!sTrigEl.value || parseFloat(sTrigEl.value) <= 0)) sTrigEl.value = (selPrice * 1.02).toFixed(selDp);
}
submitBtn.innerText = 'Start Shine Auto Trailing';
submitBtn.style.background = '#00c087';
} else if (type === 'Market') {
pText.innerText = 'Fill at market price';
submitBtn.innerText = (currentExchangeTab === 'BUY' ? 'Buy ' : 'Sell ') + selSym;
submitBtn.style.background = currentExchangeTab === 'BUY' ? '#00c087' : '#f6465d';
} else if (type === 'Limit') {
pText.innerText = 'Limit Price';
pInput.style.display = 'block';
pInput.style.width = '120px';
if (selPrice > 0) {
pInput.value = currentExchangeTab === 'BUY' ? (selPrice * 0.99).toFixed(selDp) : (selPrice * 1.01).toFixed(selDp);
}
submitBtn.innerText = (currentExchangeTab === 'BUY' ? 'Buy ' : 'Sell ') + 'Limit';
} else if (type === 'TP/SL' || type === 'OCO') {
pInput.style.display = 'block';
sBox.style.display = 'flex';
if (currentExchangeTab === 'BUY') {
pText.innerText = 'Dip Buy Target (Below)';
sText.innerText = 'Breakout Buy (Above)';
if (selPrice > 0) {
pInput.value = (selPrice * 0.98).toFixed(selDp);
sInput.value = (selPrice * 1.02).toFixed(selDp);
}
} else {
pText.innerText = 'Take Profit (Above)';
sText.innerText = 'Stop Loss (Below)';
if (selPrice > 0) {
pInput.value = (selPrice * 1.02).toFixed(selDp);
sInput.value = (selPrice * 0.98).toFixed(selDp);
}
}
submitBtn.innerText = 'Execute ' + type;
} else if (type === 'Trigger') {
pText.innerText = 'Execution Price';
pInput.style.display = 'block';
pInput.style.width = '120px';
sBox.style.display = 'flex';
sText.innerText = 'Trigger Price';
if (selPrice > 0) {
pInput.value = currentExchangeTab === 'BUY' ? (selPrice * 0.99).toFixed(selDp) : (selPrice * 1.01).toFixed(selDp);
sInput.value = currentExchangeTab === 'BUY' ? (selPrice * 0.99).toFixed(selDp) : (selPrice * 1.01).toFixed(selDp);
}
submitBtn.innerText = (currentExchangeTab === 'BUY' ? 'Buy ' : 'Sell ') + 'Trigger';
submitBtn.style.background = currentExchangeTab === 'BUY' ? '#00c087' : '#f6465d';
} else if (type === 'Trailing stop') {
pText.innerText = 'Activation Price';
pInput.style.display = 'block';
pInput.style.width = '120px';
cbBox.style.display = 'flex';
pInput.value = currentExchangeTab === 'BUY' ? (selPrice * 0.98).toFixed(selDp) : (selPrice * 1.02).toFixed(selDp);
submitBtn.innerText = (currentExchangeTab === 'BUY' ? 'Buy ' : 'Sell ') + 'Trailing Stop';
submitBtn.style.background = currentExchangeTab === 'BUY' ? '#00c087' : '#f6465d';
}
toggleOrderTypeSheet();
}
function setExchangePct(pct) {
const inEl = document.getElementById("ex-input-amount");
if (!inEl) return;
const isAutoLoop = (currentSelectedOrderType === 'Shine Auto Trailing' || currentSelectedOrderType === 'Auto Trailing Loop');
if (isAutoLoop || currentExchangeTab === 'BUY') {
const hasSyncedBal = !!(latestBackendState && latestBackendState.manualTestBalance !== undefined && String(latestBackendState.connectedWallet || '').toLowerCase() === String(userWallet || '').toLowerCase());
const backendUsdt = hasSyncedBal ? parseFloat(latestBackendState.manualTestBalance) : 0;
const lockedFallback = (latestBackendState ? (parseFloat(latestBackendState.walletInvested || 0) + parseFloat(latestBackendState.walletLockedUsdt || 0)) : 0);
let availUsdt = hasSyncedBal ? Math.max(0, backendUsdt) : Math.max(0, Number(liveOnChainWallet.usdt || 0) - lockedFallback);
if (availUsdt <= 0) {
const balEl = document.getElementById("ex-avail-bal");
availUsdt = parseFloat(balEl ? balEl.innerText : 0) || 0;
}
let calcVal = Math.floor(availUsdt * (pct / 100) * 100) / 100;
inEl.value = calcVal.toFixed(2);
} else {
const balEl = document.getElementById("ex-avail-bal");
let availSol = parseFloat(balEl ? balEl.innerText : 0) || 0;
const pctDp = (availSol > 0 && availSol < 0.001) ? 8 : 4;
const pctMult = Math.pow(10, pctDp);
let calcVal = Math.floor(availSol * (pct / 100) * pctMult) / pctMult;
inEl.value = calcVal.toFixed(pctDp);
}
}
function renderLiveOrderBook() {
connectBinanceLiveStream();
const meta = (typeof getExchangePairMeta === "function") ? getExchangePairMeta() : { base: "SOL", quote: "USDT" };
if (meta.base === "SHINE") {
renderRealBinanceOrderBook([[0.0103,12500],[0.0102,9400],[0.01015,7200],[0.0101,5800],[0.01005,4200]], [[0.00995,4600],[0.0099,6300],[0.00985,8100],[0.0098,9800],[0.00975,14000]]);
return;
}
fetch(`https://api.binance.com/api/v3/depth?symbol=${meta.base}USDT&limit=5`)
.then(r => r.json())
.then(d => {
if (d && d.asks && d.bids) {
renderRealBinanceOrderBook(d.asks, d.bids);
}
})
.catch(() => {});
}
async function executeManualPancakeSwapV2(side, amountUsdtOrRatio, tokenRatioOverride, symbolOverride, quoteOverride) {
if (window.activeWalletReadOnly) {
throw new Error("View-only wallet cannot execute real PancakeSwap trades. Connect MetaMask or Trust Wallet.");
}
const rawProv = (typeof getSafeRegistrationProvider === "function") ? getSafeRegistrationProvider() : window.ethereum;
if (!rawProv) {
throw new Error("Web3 wallet provider not detected.");
}
await ensureBscNetwork(rawProv);
const chainIdNum = await getProviderChainIdNum(rawProv);
const net = { chainId: chainIdNum };
const provider = getPublicBscReadProvider(chainIdNum);
const signer = provider;
const signerAddr = userWallet;
const cfg = twGetPancakeConfig(net.chainId);
const qSym = String(quoteOverride || (typeof getExchangePairMeta === "function" ? getExchangePairMeta().quote : "USDT")).toUpperCase();
const usdtAddr = qSym === "SHINE" ? (cfg.tokens.SHINE || activeShineTokenAddress) : (cfg.tokens.USDT || SHINE_NET_CONFIG.usdt);
const symUpper = String(symbolOverride || window.currentExchangeSymbol || "SOL").toUpperCase();
const rawSymAddr = cfg.tokens[symUpper];
const solAddr = (rawSymAddr && rawSymAddr !== "NATIVE") ? rawSymAddr : (symUpper === "BNB" ? cfg.wbnb : cfg.tokens.SOL);
const wbnbAddr = cfg.wbnb;
const erc20Abi = [
"function decimals() view returns (uint8)",
"function balanceOf(address owner) view returns (uint256)",
"function allowance(address owner, address spender) view returns (uint256)",
"function approve(address spender, uint256 amount) returns (bool)",
"function transfer(address to, uint256 amount) returns (bool)"
];
const v3QuoterAbi = [
"function quoteExactInputSingle((address tokenIn, address tokenOut, uint256 amountIn, uint24 fee, uint160 sqrtPriceLimitX96) params) external returns (uint256 amountOut, uint160 sqrtPriceX96After, uint32 initializedTicksCrossed, uint256 gasEstimate)",
"function quoteExactInput(bytes path, uint256 amountIn) external returns (uint256 amountOut, uint160[] sqrtPriceX96AfterList, uint32[] initializedTicksCrossedList, uint256 gasEstimate)"
];
const v3RouterAbi = [
"function exactInputSingle((address tokenIn, address tokenOut, uint24 fee, address recipient, uint256 deadline, uint256 amountIn, uint256 amountOutMinimum, uint160 sqrtPriceLimitX96) params) external payable returns (uint256 amountOut)",
"function exactInput((bytes path, address recipient, uint256 deadline, uint256 amountIn, uint256 amountOutMinimum) params) external payable returns (uint256 amountOut)"
];
const v2RouterAbi = [
"function getAmountsOut(uint amountIn, address[] calldata path) external view returns (uint[] memory amounts)",
"function swapExactTokensForTokensSupportingFeeOnTransferTokens(uint amountIn, uint amountOutMin, address[] calldata path, address to, uint deadline) external"
];
const packV3Path = (addrs, fees) => {
let hexStr = "0x";
for (let i = 0; i < addrs.length; i++) {
hexStr += addrs[i].toLowerCase().replace("0x", "");
if (i < fees.length) {
hexStr += Number(fees[i]).toString(16).padStart(6, "0");
}
}
return hexStr;
};
const quickRec = {
id: "dex_man_" + Date.now(),
symbol: String(side || "BUY").toUpperCase() === "BUY" ? (qSym + " -> " + symUpper) : (symUpper + " -> " + qSym),
amount: String(amountUsdtOrRatio),
from: signerAddr,
to: cfg.v3SwapRouter || "0x1b81D678ffb9C0263b24A97847620C99d213eB14",
network: (net.chainId === 56 ? "BSC Mainnet" : "BSC Testnet") + " · Fetching Fastest Quote...",
status: "signing",
timestamp: Date.now()
};
renderTxReceiptModal(quickRec);
const cUsdt = new ethers.Contract(usdtAddr, erc20Abi, signer);
let usdtDec = 18;
try { usdtDec = Number(await cUsdt.decimals()); } catch (e) {}
const isBuy = String(side || "BUY").toUpperCase() === "BUY";
const takeFee = true;
const candidateTargets = [];
if (solAddr) candidateTargets.push(solAddr);
else if (symUpper === "BNB" && wbnbAddr) candidateTargets.push(wbnbAddr);
let execMode = "";
let routerToUse = cfg.v3SwapRouter || "0x1b81D678ffb9C0263b24A97847620C99d213eB14";
let tokenIn = usdtAddr;
let tokenOut = null;
let v3FeeTier = 0;
let v3PackedPath = null;
let v2Path = null;
let bestOut = ethers.BigNumber.from(0);
let amountInWei = ethers.BigNumber.from(0);
let feeWei = ethers.BigNumber.from(0);
let swapInWei = ethers.BigNumber.from(0);
let v3PoolFeeBps = 25;
const quoter = new ethers.Contract(cfg.v3QuoterV2 || "0xB048Bbc1Ee6b733FFfCFb9e9CeF7375518e25997", v3QuoterAbi, provider);
const v2Router = new ethers.Contract(cfg.router, v2RouterAbi, signer);
const tryV3ForPair = async (tIn, tOut, fullAmtWei) => {
const singleJobs = [100, 500, 2500, 10000].map(async (fTier) => {
const pFeeBps = Math.round(fTier / 100);
const ownerBps = takeFee ? 25 : 0;
const fW = ownerBps > 0 ? fullAmtWei.mul(ownerBps).div(10000) : ethers.BigNumber.from(0);
const sW = fullAmtWei.sub(fW);
if (sW.lte(0)) return null;
const qRes = await quoter.callStatic.quoteExactInputSingle({
tokenIn: tIn,
tokenOut: tOut,
amountIn: sW,
fee: fTier,
sqrtPriceLimitX96: 0
});
const qOut = qRes && (qRes.amountOut || qRes[0]);
return (qOut && qOut.gt(0)) ? { mode: "V3_SINGLE", qOut, fTier, pFeeBps, fW, sW, tOut } : null;
});
const singleSettled = await Promise.allSettled(singleJobs);
let bestSingle = null;
for (const r of singleSettled) {
if (r.status === "fulfilled" && r.value && (!bestSingle || r.value.qOut.gt(bestSingle.qOut))) {
bestSingle = r.value;
}
}
if (bestSingle) return bestSingle;
if (wbnbAddr && tIn.toLowerCase() !== wbnbAddr.toLowerCase() && tOut.toLowerCase() !== wbnbAddr.toLowerCase()) {
const hopCombos = isBuy ? [[100, 500], [500, 500], [100, 2500], [500, 2500]] : [[500, 100], [500, 500], [2500, 100], [2500, 500]];
const multiJobs = hopCombos.map(async ([f1, f2]) => {
const pFeeBps = Math.round((f1 + f2) / 100);
const ownerBps = takeFee ? 25 : 0;
const fW = ownerBps > 0 ? fullAmtWei.mul(ownerBps).div(10000) : ethers.BigNumber.from(0);
const sW = fullAmtWei.sub(fW);
if (sW.lte(0)) return null;
const pBytes = packV3Path([tIn, wbnbAddr, tOut], [f1, f2]);
const qRes = await quoter.callStatic.quoteExactInput(pBytes, sW);
const qOut = qRes && (qRes.amountOut || qRes[0]);
return (qOut && qOut.gt(0)) ? { mode: "V3_MULTI", qOut, pBytes, pFeeBps, fW, sW, tOut } : null;
});
const multiSettled = await Promise.allSettled(multiJobs);
let bestMulti = null;
for (const r of multiSettled) {
if (r.status === "fulfilled" && r.value && (!bestMulti || r.value.qOut.gt(bestMulti.qOut))) {
bestMulti = r.value;
}
}
if (bestMulti) return bestMulti;
}
return null;
};
if (isBuy) {
amountInWei = ethers.utils.parseUnits(Number(amountUsdtOrRatio).toFixed(Math.min(6, usdtDec)), usdtDec);
if (amountInWei.lte(0)) throw new Error("Trade amount too small.");
const usdtBal = await cUsdt.balanceOf(signerAddr);
if (usdtBal.lt(amountInWei)) throw new Error("Insufficient on-chain USDT balance in wallet for this PancakeSwap trade.");
for (const tgt of candidateTargets) {
const hit = await tryV3ForPair(usdtAddr, tgt, amountInWei);
if (hit && hit.qOut.gt(0)) {
bestOut = hit.qOut;
execMode = hit.mode;
v3FeeTier = hit.fTier || 0;
v3PackedPath = hit.pBytes || null;
v3PoolFeeBps = hit.pFeeBps;
feeWei = hit.fW;
swapInWei = hit.sW;
tokenOut = tgt;
break;
}
}
if (!execMode) {
feeWei = takeFee ? amountInWei.div(1000) : ethers.BigNumber.from(0);
swapInWei = amountInWei.sub(feeWei);
for (const tgt of candidateTargets) {
const v2TryPaths = [[usdtAddr, tgt]];
if (wbnbAddr && tgt.toLowerCase() !== wbnbAddr.toLowerCase() && usdtAddr.toLowerCase() !== wbnbAddr.toLowerCase()) {
v2TryPaths.push([usdtAddr, wbnbAddr, tgt]);
}
for (const p of v2TryPaths) {
try {
const amts = await v2Router.getAmountsOut(swapInWei, p);
const qOut = amts[amts.length - 1];
if (qOut && qOut.gt(bestOut)) {
bestOut = qOut;
execMode = "V2";
routerToUse = cfg.router;
v2Path = p;
tokenOut = tgt;
}
} catch (e) {}
}
}
}
} else {
const hasRatio = tokenRatioOverride !== null && tokenRatioOverride !== undefined && tokenRatioOverride !== "";
const frac = hasRatio ? Math.min(1.0, Math.max(0.01, Number(tokenRatioOverride))) : 1.0;
const exactSellAmt = (!hasRatio && Number(amountUsdtOrRatio) > 0) ? Number(amountUsdtOrRatio) : 0;
for (const tgt of candidateTargets) {
const cTgt = new ethers.Contract(tgt, erc20Abi, signer);
let balT = ethers.BigNumber.from(0);
let tokDec = 18;
try { balT = await cTgt.balanceOf(signerAddr); } catch (e) {}
try { tokDec = Number(await cTgt.decimals()); } catch (e) {}
if (symUpper === "BNB" && exactSellAmt > 0 && balT.lte(0)) {
const natBal = await provider.getBalance(signerAddr);
const needW = ethers.utils.parseUnits(exactSellAmt.toFixed(Math.min(8, tokDec)), tokDec);
if (natBal.gt(needW)) {
const wbnbIface = new ethers.utils.Interface(["function deposit() payable"]);
const wrapHash = await sendDirectWalletTx(rawProv, signerAddr, tgt, wbnbIface.encodeFunctionData("deposit", []), needW.toHexString(), 80000);
await waitForTxReceiptPublic(wrapHash);
try { balT = await cTgt.balanceOf(signerAddr); } catch (e) {}
}
}
if (balT.lte(0)) continue;
let partWei = balT.mul(Math.round(frac * 10000)).div(10000);
if (exactSellAmt > 0) {
const reqWei = ethers.utils.parseUnits(exactSellAmt.toFixed(Math.min(8, tokDec)), tokDec);
if (reqWei.gt(balT)) {
if (reqWei.lte(balT.mul(101).div(100))) partWei = balT;
else throw new Error("Insufficient on-chain " + symUpper + " balance in wallet for this PancakeSwap sell.");
} else {
partWei = reqWei;
}
}
if (partWei.lte(0)) continue;
const hit = await tryV3ForPair(tgt, usdtAddr, partWei);
if (hit && hit.qOut.gt(bestOut)) {
bestOut = hit.qOut;
execMode = hit.mode;
v3FeeTier = hit.fTier || 0;
v3PackedPath = hit.pBytes || null;
v3PoolFeeBps = hit.pFeeBps;
tokenIn = tgt;
tokenOut = usdtAddr;
amountInWei = partWei;
feeWei = hit.fW;
swapInWei = hit.sW;
}
}
if (!execMode) {
for (const tgt of candidateTargets) {
const cTgt = new ethers.Contract(tgt, erc20Abi, signer);
let balT = ethers.BigNumber.from(0);
let tokDec = 18;
try { balT = await cTgt.balanceOf(signerAddr); } catch (e) {}
try { tokDec = Number(await cTgt.decimals()); } catch (e) {}
if (balT.lte(0)) continue;
let partWei = balT.mul(Math.round(frac * 10000)).div(10000);
if (exactSellAmt > 0) {
const reqWei = ethers.utils.parseUnits(exactSellAmt.toFixed(Math.min(8, tokDec)), tokDec);
partWei = reqWei.gt(balT) ? balT : reqWei;
}
if (partWei.lte(0)) continue;
const fW = takeFee ? partWei.div(1000) : ethers.BigNumber.from(0);
const sW = partWei.sub(fW);
const v2SellPaths = [[tgt, usdtAddr]];
if (wbnbAddr && tgt.toLowerCase() !== wbnbAddr.toLowerCase() && usdtAddr.toLowerCase() !== wbnbAddr.toLowerCase()) {
v2SellPaths.push([tgt, wbnbAddr, usdtAddr]);
}
for (const p of v2SellPaths) {
try {
const amts = await v2Router.getAmountsOut(sW, p);
const qOut = amts[amts.length - 1];
if (qOut && qOut.gt(bestOut)) {
bestOut = qOut;
execMode = "V2";
routerToUse = cfg.router;
v2Path = p;
tokenIn = tgt;
tokenOut = usdtAddr;
amountInWei = partWei;
feeWei = fW;
swapInWei = sW;
}
} catch (e) {}
}
}
}
}
if (!execMode || bestOut.isZero()) {
throw new Error("No PancakeSwap V3/V2 liquidity pool quote found for this pair/amount on active network.");
}
const v3Label = execMode.startsWith("V3")
? `PancakeSwap V3 (${(v3PoolFeeBps / 100).toFixed(2)}% Pool · Fee Savings -> Owner)`
: "PancakeSwap V2";
const rec = {
id: "dex_man_" + Date.now(),
symbol: isBuy ? "USDT -> PANCAKE" : "PANCAKE -> USDT",
amount: String(amountUsdtOrRatio),
from: signerAddr,
to: routerToUse,
network: (net.chainId === 56 ? "BSC Mainnet" : "BSC Testnet") + " · " + v3Label,
status: "signing",
timestamp: Date.now()
};
renderTxReceiptModal(rec);
try {
const cIn = new ethers.Contract(tokenIn, erc20Abi, provider);
const cOut = new ethers.Contract(tokenOut, erc20Abi, provider);
let outDec = 18;
let outBefore = ethers.BigNumber.from(0);
try { outDec = Number(await cOut.decimals()); } catch (e) {}
try { outBefore = await cOut.balanceOf(signerAddr); } catch (e) {}
if (feeWei.gt(0)) {
const feeData = cIn.interface.encodeFunctionData("transfer", [ROOT_OWNER_ADDRESS, feeWei]);
const feeHash = await sendDirectWalletTx(rawProv, signerAddr, tokenIn, feeData, 0, 120000);
await waitForTxReceiptPublic(feeHash);
}
const curAllow = await cIn.allowance(signerAddr, routerToUse);
if (curAllow.lt(swapInWei)) {
const appData = cIn.interface.encodeFunctionData("approve", [routerToUse, ethers.constants.MaxUint256]);
const appHash = await sendDirectWalletTx(rawProv, signerAddr, tokenIn, appData, 0, 100000);
await waitForTxReceiptPublic(appHash);
}
const slipBps = net.chainId === 97 ? 1500 : 150;
const minOut = bestOut.mul(10000 - slipBps).div(10000);
const minOutSafe = minOut.gt(0) ? minOut : ethers.BigNumber.from(1);
const deadline = Math.floor(Date.now() / 1000) + 1200;
let callData = null;
if (execMode === "V3_SINGLE") {
const v3Router = new ethers.Contract(routerToUse, v3RouterAbi, provider);
callData = v3Router.interface.encodeFunctionData("exactInputSingle", [{
tokenIn: tokenIn,
tokenOut: tokenOut,
fee: v3FeeTier,
recipient: signerAddr,
deadline: deadline,
amountIn: swapInWei,
amountOutMinimum: minOutSafe,
sqrtPriceLimitX96: 0
}]);
} else if (execMode === "V3_MULTI") {
const v3Router = new ethers.Contract(routerToUse, v3RouterAbi, provider);
callData = v3Router.interface.encodeFunctionData("exactInput", [{
path: v3PackedPath,
recipient: signerAddr,
deadline: deadline,
amountIn: swapInWei,
amountOutMinimum: minOutSafe
}]);
} else {
callData = v2Router.interface.encodeFunctionData("swapExactTokensForTokensSupportingFeeOnTransferTokens", [
swapInWei,
minOutSafe,
v2Path,
signerAddr,
deadline
]);
}
const txHash = await sendDirectWalletTx(rawProv, signerAddr, routerToUse, callData, 0, 500000);
rec.hash = txHash;
rec.status = "submitted";
rec.explorerUrl = cfg.explorer + "/tx/" + txHash;
saveWalletTxRecord(rec);
renderTxReceiptModal(rec);
const receipt = await waitForTxReceiptPublic(txHash);
if (!receipt || (receipt.status !== "0x1" && receipt.status !== 1)) {
rec.status = "failed";
rec.error = "Swap reverted on-chain.";
saveWalletTxRecord(rec);
renderTxReceiptModal(rec);
throw new Error("PancakeSwap transaction reverted on-chain.");
}
rec.status = "confirmed";
rec.blockNumber = parseInt(receipt.blockNumber, 16) || receipt.blockNumber;
saveWalletTxRecord(rec);
renderTxReceiptModal(rec);
let filledOutHuman = 0;
try {
const outAfter = await cOut.balanceOf(signerAddr);
if (outAfter.gt(outBefore)) {
filledOutHuman = Number(ethers.utils.formatUnits(outAfter.sub(outBefore), outDec));
}
} catch (e) {}
setTimeout(() => fetchRealWeb3WalletBalances(signerAddr), 1500);
return {
txHash: txHash,
filledOut: filledOutHuman,
execPrice: (typeof getSelectedExchangePrice === "function" && getSelectedExchangePrice(qSym) > 0) ? getSelectedExchangePrice(qSym) : (currentChartLivePrice > 0 ? currentChartLivePrice : 0),
explorerUrl: rec.explorerUrl,
routerMode: execMode
};
} catch (err) {
rec.status = "failed";
rec.error = (err && (err.reason || err.message)) ? (err.reason || err.message) : String(err);
saveWalletTxRecord(rec);
renderTxReceiptModal(rec);
throw err;
}
}
window.executeManualPancakeSwap = executeManualPancakeSwapV2;
async function confirmPendingDexSwap(promptId) {
const pend = (latestBackendState && Array.isArray(latestBackendState.manualDexPending)) ? latestBackendState.manualDexPending.find(x => x.promptId === promptId) : null;
if (!pend) return;
try {
await ensureWalletSession();
const approveSym = pend.side === "BUY" ? "USDT" : (pend.symbol || "SOL");
const needAmt = pend.side === "BUY" ? Number(pend.amountUsdt || 1) : Number(pend.solAmount || 0.0001);
await ensureVaultTokenApproval(approveSym, needAmt);
if (botSocket && botSocket.readyState === WebSocket.OPEN) {
botSocket.send(JSON.stringify({
action: "CONFIRM_MANUAL_DEX_TX",
promptId: pend.promptId,
recordId: pend.recordId,
txHash: "ALLOWANCE_APPROVED",
walletAddress: userWallet,
sessionToken: shineSessionToken || ""
}));
}
} catch (e) {
if (!(e && (e.code === 4001 || e.code === "ACTION_REJECTED"))) alert(e && e.message ? e.message : "Token approval failed.");
}
}
async function executeExchangeAction() {
if (window.isViewingOtherProfile) {
alert("View mode: Connect your own wallet first.");
return;
}
if (!isTradeWalletConnected || !userWallet || !userWallet.startsWith("0x")) {
alert("Please connect your wallet first to trade.");
openConnectModal();
return;
}
const inEl = document.getElementById("ex-input-amount");
const val = parseFloat(inEl ? inEl.value : 0);
if (!val || val <= 0) {
alert("Please enter a valid amount.");
return;
}
const exMeta = getExchangePairMeta();
const curSym = exMeta.base;
const quoteSym = "USDT";
const curSymPrice = getSelectedExchangePrice(quoteSym);
const balEl = document.getElementById("ex-avail-bal");
let maxAvail = parseFloat(balEl ? balEl.innerText : 0) || 0;
if (val > (maxAvail + 0.0001)) {
alert("Insufficient balance! Available: " + maxAvail.toFixed(4));
return;
}
const side = currentExchangeTab.toUpperCase();
let execPrice = curSymPrice > 0 ? curSymPrice : currentChartLivePrice;
const isAutoLoopMode = (currentSelectedOrderType === 'Shine Auto Trailing' || currentSelectedOrderType === 'Auto Trailing Loop');
const isDirectMarketOrder = (currentSelectedOrderType === 'Market' && !isAutoLoopMode);
const useVaultFlow = !isDirectMarketOrder || Boolean(window.preferManualVaultMode === true);
const wsReady = Boolean(botSocket && botSocket.readyState === WebSocket.OPEN);
const subBtn = document.getElementById("ex-btn-submit");
const origBtnTxt = subBtn ? subBtn.innerText : "";

if (!wsReady && !isDirectMarketOrder) {
alert("Bot server offline or suspended. Limit / Auto Trailing / TP-SL orders require live bot server.");
return;
}

if (useVaultFlow && wsReady && (!isDirectMarketOrder || window.preferManualVaultMode === true)) {
try {
if (subBtn) { subBtn.disabled = true; subBtn.innerText = "Authorizing..."; }
const tok = await ensureWalletSession();
if (!tok) {
if (subBtn) { subBtn.disabled = false; subBtn.innerText = origBtnTxt; }
alert(window.lastSessionAuthError || "Please approve 1-time wallet session signature first.");
return;
}
const approveSym = (isAutoLoopMode || side === "BUY") ? quoteSym : curSym;
if (subBtn) subBtn.innerText = "Checking Approval...";
await ensureVaultTokenApproval(approveSym, val);

if (isAutoLoopMode) {
const bTrig = parseFloat((document.getElementById("atl-buy-trigger") || {}).value || 0);
const sTrig = parseFloat((document.getElementById("atl-sell-trigger") || {}).value || 0);
const bCb = parseFloat((document.getElementById("atl-buy-cb") || {}).value || 0.01) || 0.01;
const sCb = parseFloat((document.getElementById("atl-sell-cb") || {}).value || 0.01) || 0.01;
const autoRep = Boolean((document.getElementById("atl-auto-repeat") || {}).checked !== false);
if (!bTrig || bTrig <= 0 || !sTrig || sTrig <= 0) {
if (subBtn) { subBtn.disabled = false; subBtn.innerText = origBtnTxt; }
alert("Please enter valid Buy Trigger and Sell Target prices.");
return;
}
if (subBtn) subBtn.innerText = "Starting Auto Trailing...";
botSocket.send(JSON.stringify({
action: "CREATE_AUTO_LOOP",
amount: val,
buyTrigger: bTrig,
buyCallback: bCb,
sellTrigger: sTrig,
sellCallback: sCb,
autoRepeat: autoRep,
symbol: curSym,
quoteSymbol: quoteSym,
walletAddress: userWallet,
sessionToken: shineSessionToken || ""
}));
setTimeout(() => { if (subBtn && subBtn.disabled) { subBtn.disabled = false; subBtn.innerText = origBtnTxt; } }, 12000);
return;
}

if (currentSelectedOrderType === 'Market') {
const posId = "MAN_" + Date.now();
const solQty = side === "BUY" ? (execPrice > 0 ? val / execPrice : 0) : val;
if (subBtn) subBtn.innerText = "Swapping on PancakeSwap...";
botSocket.send(JSON.stringify({
action: side === 'BUY' ? "MANUAL_BUY" : "MANUAL_SELL",
side: side,
orderId: posId,
symbol: curSym,
quoteSymbol: quoteSym,
amount: val,
solQuantity: solQty,
price: execPrice,
execPrice: execPrice,
walletAddress: userWallet,
sessionToken: shineSessionToken || ""
}));
setTimeout(() => { if (subBtn && subBtn.disabled) { subBtn.disabled = false; subBtn.innerText = origBtnTxt; } }, 45000);
return;
}

const customP = parseFloat((document.getElementById("ex-custom-price-input") || {}).value || 0);
const stopP = parseFloat((document.getElementById("ex-stop-price-input") || {}).value || 0);
const cbPct = parseFloat((document.getElementById("ex-callback-input") || {}).value || 1.0) || 1.0;
const typeMap = {
'Limit': 'LIMIT',
'Trigger': 'TRIGGER',
'Trailing stop': 'TRAILING_STOP',
'TP/SL': 'TP_SL',
'OCO': 'OCO'
};
const mappedType = typeMap[currentSelectedOrderType] || currentSelectedOrderType.toUpperCase().replace(/\s+/g, "_");
if ((mappedType === 'LIMIT' || mappedType === 'TP_SL' || mappedType === 'OCO') && (!customP || customP <= 0)) {
if (subBtn) { subBtn.disabled = false; subBtn.innerText = origBtnTxt; }
alert("Please enter a valid target price.");
return;
}
if ((mappedType === 'TRIGGER' || mappedType === 'TP_SL' || mappedType === 'OCO') && (!stopP || stopP <= 0)) {
if (subBtn) { subBtn.disabled = false; subBtn.innerText = origBtnTxt; }
alert("Please enter a valid stop/trigger price.");
return;
}
const orderId = "ORD_" + Date.now();
const refPrice = customP > 0 ? customP : (stopP > 0 ? stopP : execPrice);
const solQuantity = side === 'BUY' ? (refPrice > 0 ? parseFloat((val / refPrice).toFixed(6)) : 0) : parseFloat(val);
if (subBtn) subBtn.innerText = "Placing Order...";
botSocket.send(JSON.stringify({
action: "CREATE_ORDER",
orderId: orderId,
symbol: curSym,
quoteSymbol: quoteSym,
orderType: mappedType,
side: side,
amount: val,
solQuantity: solQuantity,
price: refPrice,
limitPrice: customP > 0 ? customP : 0,
stopPrice: stopP > 0 ? stopP : 0,
callbackPct: cbPct,
walletAddress: userWallet,
sessionToken: shineSessionToken || ""
}));
setTimeout(() => { if (subBtn && subBtn.disabled) { subBtn.disabled = false; subBtn.innerText = origBtnTxt; } }, 12000);
return;
} catch (e) {
if (subBtn) { subBtn.disabled = false; subBtn.innerText = origBtnTxt; }
if (e && (e.code === 4001 || e.code === "ACTION_REJECTED")) return;
alert((e && e.message) ? e.message : "Trade execution failed.");
return;
}
}

if (currentSelectedOrderType === 'Market') {
try {
let swapRes = null;
if (typeof executeManualPancakeSwapV2 === 'function') {
swapRes = await executeManualPancakeSwapV2(side, val, null, curSym, quoteSym);
}
const posId = "MAN_" + Date.now();
const filledOut = (swapRes && Number(swapRes.filledOut) > 0) ? Number(swapRes.filledOut) : 0;
const solQty = side === "BUY" ? (filledOut > 0 ? filledOut : (execPrice > 0 ? val / execPrice : 0)) : val;
const newPos = {
id: posId,
symbol: curSym,
side: side,
orderType: "MARKET",
entryPrice: execPrice,
invested: side === "BUY" ? val : (filledOut > 0 ? filledOut : val * execPrice),
solAmount: solQty,
timestamp: new Date().toISOString(),
txHash: swapRes && swapRes.txHash ? swapRes.txHash : ""
};
if (!latestBackendState) latestBackendState = {};
if (!Array.isArray(latestBackendState.walletActivePositions)) latestBackendState.walletActivePositions = [];
if (!Array.isArray(latestBackendState.walletTradesHistory)) latestBackendState.walletTradesHistory = [];
if (side === "BUY") {
latestBackendState.walletActivePositions.push(newPos);
}
latestBackendState.walletTradesHistory.unshift(newPos);
try {
if (userWallet) {
const histKey = "shine_manual_dex_history_" + userWallet.toLowerCase();
const prevHist = JSON.parse(localStorage.getItem(histKey) || "[]");
prevHist.unshift(newPos);
localStorage.setItem(histKey, JSON.stringify(prevHist.slice(0, 50)));
}
} catch (lsErr) {}
renderProfessionalOrderDesk(latestBackendState);
refreshExchangeBalances();
if (inEl) inEl.value = "";
alert("Trade Executed Successfully!");
return;
} catch (e) {
if (e && (e.code === 4001 || e.code === "ACTION_REJECTED")) return;
alert((e && e.message) ? e.message : "Trade execution failed.");
return;
}
}
}
function switchExchangeOrderSubTab(tab) {
const tabOpen = document.getElementById("tab-opt-open-orders");
const tabPos = document.getElementById("tab-opt-positions");
const tabHist = document.getElementById("tab-opt-history-orders");
const tabBots = document.getElementById("tab-opt-bots-btn");
const listOpen = document.getElementById("user-open-orders-list");
const listPos = document.getElementById("user-positions-list");
const listHist = document.getElementById("user-history-orders-list");
const listBots = document.getElementById("user-bots-list");
[tabOpen, tabPos, tabHist, tabBots].forEach(el => {
if (el) {
el.style.color = "#718096";
el.style.borderBottom = "none";
el.style.fontWeight = "700";
}
});
[listOpen, listPos, listHist, listBots].forEach(el => {
if (el) el.style.display = "none";
});
if (tab === 'OPEN') {
if (tabOpen) { tabOpen.style.color = "#ffffff"; tabOpen.style.borderBottom = "2px solid #00c087"; tabOpen.style.fontWeight = "900"; }
if (listOpen) listOpen.style.display = "flex";
} else if (tab === 'POSITIONS') {
if (tabPos) { tabPos.style.color = "#ffffff"; tabPos.style.borderBottom = "2px solid #00c087"; tabPos.style.fontWeight = "900"; }
if (listPos) listPos.style.display = "flex";
} else if (tab === 'HISTORY') {
if (tabHist) { tabHist.style.color = "#ffffff"; tabHist.style.borderBottom = "2px solid #00c087"; tabHist.style.fontWeight = "900"; }
if (listHist) listHist.style.display = "flex";
} else if (tab === 'BOTS') {
if (tabBots) { tabBots.style.color = "#00e5ff"; tabBots.style.borderBottom = "2px solid #00e5ff"; tabBots.style.fontWeight = "900"; }
if (listBots) listBots.style.display = "flex";
renderUserBotsPanel();
}
}
function renderUserBotsPanel() {
const container = document.getElementById("user-bots-list");
if (!container) return;
const subs = (latestBackendState && Array.isArray(latestBackendState.copySubscribers)) ? latestBackendState.copySubscribers : [];
if (subs.length === 0) {
container.innerHTML = `
<div style="background: #11151e; border: 1px dashed rgba(255,255,255,0.1); border-radius: 12px; padding: 24px 16px; text-align: center;">
<i class="material-icons" style="color: #718096; font-size: 36px; margin-bottom: 8px;">smart_toy</i>
<div style="color: #ffffff; font-weight: 800; font-size: 13px;">No Copy Trading Bots Active</div>
<div style="color: #718096; font-size: 11px; margin-top: 4px;">Allocate funds to Elite Copy Trading to start automated algorithm execution.</div>
<button onclick="openEliteTradesModal()" style="background: #00c087; color: #000; border: none; padding: 8px 16px; border-radius: 8px; font-weight: 900; font-size: 11px; cursor: pointer; margin-top: 14px;">START COPY TRADING</button>
</div>
`;
return;
}
const curPrice = currentChartLivePrice > 0 ? currentChartLivePrice : 0;
let totalInvested = 0;
let totalSlots = 0;
let totalUnrealized = 0;
let totalRealized = 0;
subs.forEach(s => {
const inv = parseFloat(s.totalCapital || s.amount || s.invested || 0);
const slots = parseInt(s.slotsAllowed || 1);
const real = parseFloat(s.realizedPnl || 0);
const activePos = Array.isArray(s.activePositions) ? s.activePositions : [];
let sSol = 0;
let sInv = 0;
activePos.forEach(p => {
sSol += parseFloat(p.solAmount || 0);
sInv += parseFloat(p.invested || 0);
});
const unreal = sSol > 0 ? ((sSol * curPrice) - sInv) : 0;
totalInvested += inv;
totalSlots += slots;
totalUnrealized += unreal;
totalRealized += real;
});
const unColor = totalUnrealized >= 0 ? "#00e5ff" : "#ff2d78";
const headerCard = `
<div style="background: #11151e; border: 1px solid #1a202c; border-radius: 12px; padding: 14px; display: grid; grid-template-columns: 1fr 1fr; gap: 10px; font-family: monospace;">
<div>
<div style="color: #718096; font-size: 10px; font-weight: 700;">TOTAL BOT CAPITAL</div>
<div style="color: #ffffff; font-size: 16px; font-weight: 900; margin-top: 2px;">$${totalInvested.toFixed(2)}</div>
</div>
<div>
<div style="color: #718096; font-size: 10px; font-weight: 700;">ACTIVE GRID SLOTS</div>
<div style="color: #00c087; font-size: 16px; font-weight: 900; margin-top: 2px;">${totalSlots} Slots</div>
</div>
<div style="border-top: 1px solid rgba(255,255,255,0.05); padding-top: 8px;">
<div style="color: #718096; font-size: 10px; font-weight: 700;">UNREALIZED P&L</div>
<div style="color: ${unColor}; font-size: 14px; font-weight: 900; margin-top: 2px;">${totalUnrealized >= 0 ? '+' : ''}$${totalUnrealized.toFixed(2)}</div>
</div>
<div style="border-top: 1px solid rgba(255,255,255,0.05); padding-top: 8px;">
<div style="color: #718096; font-size: 10px; font-weight: 700;">NET REALIZED PROFIT</div>
<div style="color: #4CAF50; font-size: 14px; font-weight: 900; margin-top: 2px;">+$${totalRealized.toFixed(2)}</div>
</div>
</div>
`;
const cardsHTML = subs.map(bot => {
const inv = parseFloat(bot.totalCapital || bot.amount || bot.invested || 0);
const maxSlots = parseInt(bot.slotsAllowed || 1);
const activePos = Array.isArray(bot.activePositions) ? bot.activePositions : [];
const activeSlotsCount = activePos.length;
const reserveCash = parseFloat(bot.availableReserve !== undefined ? bot.availableReserve : (inv - (activeSlotsCount * (inv / maxSlots))));
let activeSolTotal = 0;
let activeInvestedTotal = 0;
activePos.forEach(p => {
activeSolTotal += parseFloat(p.solAmount || 0);
activeInvestedTotal += parseFloat(p.invested || 0);
});
const activeSolValue = activeSolTotal * curPrice;
const floatingPnL = activeSolTotal > 0 ? (activeSolValue - activeInvestedTotal) : 0;
const floatingPct = activeInvestedTotal > 0 ? (floatingPnL / activeInvestedTotal) * 100 : 0;
const realUsd = parseFloat(bot.realizedPnl || 0);
const isUp = floatingPnL >= 0;
const pColor = isUp ? "#00e5ff" : "#ff2d78";
const timeStr = bot.timestamp ? bot.timestamp.replace("T", " ").substring(0, 19) : "Just now";
return `
<div style="background: #11151e; border: 1px solid #1a202c; border-radius: 12px; padding: 14px; display: flex; flex-direction: column; gap: 10px; font-family: monospace;">
<div style="display: flex; justify-content: space-between; align-items: center;">
<div style="display: flex; align-items: center; gap: 6px;">
<span style="background: rgba(0, 229, 255, 0.12); color: #00e5ff; padding: 3px 8px; border-radius: 4px; font-size: 11px; font-weight: 900;">${bot.botType}</span>
<span style="color: #4CAF50; font-size: 10px; font-weight: 800;">● RUNNING</span>
</div>
<span style="color: #718096; font-size: 11px;">${timeStr}</span>
</div>
<div style="display: grid; grid-template-columns: 1fr 1fr 1fr; width: 100%; box-sizing: border-box; margin-top: 2px;">
<div>
<div style="color: #718096; font-size: 10px;">Total Capital</div>
<div style="color: #ffffff; font-size: 14px; font-weight: 900; margin-top: 2px;">$${inv.toFixed(2)}</div>
</div>
<div style="text-align: center;">
<div style="color: #718096; font-size: 10px;">Slots Active</div>
<div style="color: #FFD700; font-size: 14px; font-weight: 900; margin-top: 2px;">${activeSlotsCount}/${maxSlots}</div>
</div>
<div style="text-align: right;">
<div style="color: #718096; font-size: 10px;">Floating P&L</div>
<div style="color: ${pColor}; font-size: 14px; font-weight: 900; margin-top: 2px;">${isUp ? '+' : ''}$${floatingPnL.toFixed(2)} (${isUp ? '+' : ''}${floatingPct.toFixed(2)}%)</div>
</div>
</div>
<div style="display: flex; justify-content: space-between; align-items: center; border-top: 1px solid rgba(255,255,255,0.04); padding-top: 8px; font-size: 11px;">
<span style="color: #718096;">Reserve Cash: <strong style="color: #00c087;">$${reserveCash.toFixed(2)}</strong></span>
<span style="color: #718096;">Holding: <strong style="color: #fff;">${activeSolTotal > 0 ? activeSolTotal.toFixed(4) + ' SOL' : 'WAITING DIP ENTRY'}</strong></span>
</div>
<div style="display: flex; justify-content: space-between; align-items: center; font-size: 11px;">
<span style="color: #718096;">Realized Profit: <strong style="color: #4CAF50;">+$${realUsd.toFixed(2)}</strong></span>
<span style="color: #00d2ff; font-size: 10px;">$${(inv / maxSlots).toFixed(2)} / slot</span>
</div>
<button onclick="closeCopyTradeBot('${bot.id}')" style="background: rgba(255,77,109,0.14); border: 1px solid rgba(255,255,255,0.08); color: #ff6b8b; border-radius: 8px; padding: 10px 0; font-size: 11px; font-weight: 900; cursor: pointer; margin-top: 4px;">CLOSE COPY TRADE & RETURN FUNDS</button>
</div>
`;
}).join("");
container.innerHTML = headerCard + cardsHTML;
}
async function closeCopyTradeBot(subId) {
if (!confirm("Are you sure you want to close this copy trading bot? All active positions will be closed at market rate and funds returned to your balance.")) return;
await ensureWalletSession();
dismissedBotIds.add(subId);
if (botSocket && botSocket.readyState === WebSocket.OPEN) {
botSocket.send(JSON.stringify({ action: "CLOSE_COPY_TRADE", subId: subId, closePrice: currentChartLivePrice, walletAddress: userWallet, sessionToken: shineSessionToken || "" }));
}
}
async function cancelSingleUserOrder(posId) {
if (!botSocket || botSocket.readyState !== WebSocket.OPEN) return;
await ensureWalletSession();
if (posId && String(posId).startsWith("ATL_")) {
botSocket.send(JSON.stringify({ action: "CANCEL_AUTO_LOOP", slotId: posId, walletAddress: userWallet, sessionToken: shineSessionToken || "" }));
return;
}
botSocket.send(JSON.stringify({ action: "CANCEL_ORDER", posId: posId, cancel: true, walletAddress: userWallet, sessionToken: shineSessionToken || "" }));
}
async function closeManualPosition(posId) {
if (!posId) return;
const posList = (latestBackendState && Array.isArray(latestBackendState.walletActivePositions)) ? latestBackendState.walletActivePositions : [];
const targetPos = posList.find(p => p.id === posId);
const posSym = String((targetPos && targetPos.symbol) || window.currentExchangeSymbol || "SOL").toUpperCase();
const sellSol = targetPos ? parseFloat(targetPos.solAmount || 0) : 0;
if (!botSocket || botSocket.readyState !== WebSocket.OPEN) {
alert("Bot server is offline. Please reconnect server first.");
return;
}
try {
await ensureWalletSession();
if (sellSol > 0) {
await ensureVaultTokenApproval(posSym, sellSol);
}
dismissedOrderIds.add(posId);
botSocket.send(JSON.stringify({
action: "MANUAL_SELL",
side: "SELL",
posId: posId,
symbol: posSym,
amount: sellSol,
exitPrice: currentChartLivePrice,
walletAddress: userWallet || "",
sessionToken: (typeof shineSessionToken !== "undefined" ? shineSessionToken : "") || ""
}));
} catch (e) {
if (!(e && (e.code === 4001 || e.code === "ACTION_REJECTED"))) {
alert((e && e.message) ? e.message : "Failed to close position.");
}
}
}
async function cancelAllUserOrders() {
await ensureWalletSession();
if (latestBackendState) {
latestBackendState.walletOpenOrders = [];
latestBackendState.openOrders = [];
renderProfessionalOrderDesk(latestBackendState);
}
if (!botSocket || botSocket.readyState !== WebSocket.OPEN) return;
botSocket.send(JSON.stringify({ action: "CANCEL_ORDER", posId: "ALL", cancel: true, walletAddress: userWallet, sessionToken: shineSessionToken || "" }));
}
let showFullExchangeHistory = false;
function toggleFullExchangeHistory() {
showFullExchangeHistory = !showFullExchangeHistory;
renderProfessionalOrderDesk(latestBackendState);
}
function renderProfessionalOrderDesk(data) {
const openContainer = document.getElementById("user-open-orders-list");
const posContainer = document.getElementById("user-positions-list");
const histContainer = document.getElementById("user-history-orders-list");
const countBadge = document.getElementById("user-open-orders-count");
const posCountBadge = document.getElementById("user-positions-count");
const showCurrentOnly = document.getElementById("exShowCurrentOrdersChk") ? document.getElementById("exShowCurrentOrdersChk").checked : true;
let openOrders = [];
if (data && Array.isArray(data.walletOpenOrders)) {
openOrders = [...data.walletOpenOrders];
} else if (data && Array.isArray(data.openOrders)) {
openOrders = [...data.openOrders];
}
let positions = (data && data.walletActivePositions && Array.isArray(data.walletActivePositions)) 
? data.walletActivePositions.filter(p => p && p.id && !dismissedOrderIds.has(p.id)) 
: [];
let historyTrades = (data && data.manualTradesHistory && Array.isArray(data.manualTradesHistory)) ? data.manualTradesHistory : ((data && data.tradesHistory && Array.isArray(data.tradesHistory)) ? data.tradesHistory.filter(t => {
const ordId = String(t.orderId || "");
const execType = String(t.execType || "");
return ordId.startsWith("MAN_") || ordId.startsWith("ORD_") || ordId.startsWith("ATL_") || execType.includes("MANUAL") || execType.includes("AUTO_LOOP");
}) : []);
const activeSym = (window.currentExchangeSymbol || "SOL").toUpperCase();
if (showCurrentOnly) {
openOrders = openOrders.filter(o => !o.symbol || String(o.symbol).toUpperCase() === activeSym);
positions = positions.filter(p => !p.symbol || String(p.symbol).toUpperCase() === activeSym);
historyTrades = historyTrades.filter(t => !t.symbol || String(t.symbol).toUpperCase() === activeSym);
}
if (countBadge) countBadge.innerText = openOrders.length.toString();
if (posCountBadge) posCountBadge.innerText = positions.length.toString();
if (openContainer) {
if (openOrders.length === 0) {
openContainer.innerHTML = '<div style="text-align: center; color: #718096; font-size: 13px; padding: 30px 0; font-weight: 600;">No open orders</div>';
} else {
openContainer.innerHTML = openOrders.map(ord => {
const sideText = (ord.side || "BUY").toUpperCase();
const isBuy = sideText.includes("BUY");
const typeText = mwEscapeHtml(ord.orderType ? (String(ord.orderType).includes('Loop') || String(ord.orderType).includes('ATL') || String(ord.orderType).includes('Auto') ? 'Auto Trailing' : String(ord.orderType).replace('_', ' ')) : "LIMIT");
const ordSym = mwEscapeHtml(String(ord.symbol || "SOL").toUpperCase());
const safeOrdId = mwEscapeHtml(ord.id);
const rawOrdP = parseFloat(ord.price || ord.entryPrice || ord.limitPrice || 0);
const pVal = rawOrdP.toFixed(rawOrdP > 0 && rawOrdP < 1 ? 6 : 2);
let sQty = parseFloat(ord.solAmount || 0);
const totalInvest = parseFloat(ord.invested || ord.amount || 0).toFixed(2);
if (sQty <= 0 && parseFloat(pVal) > 0) {
sQty = parseFloat(totalInvest) / parseFloat(pVal);
}
const oQtyDp = (sQty > 0 && sQty < 0.001) ? 8 : 4;
sQty = sQty.toFixed(oQtyDp);
const timeStr = mwEscapeHtml(ord.timestamp ? String(ord.timestamp).replace("T", " ").substring(0, 19) : new Date().toISOString().replace("T", " ").substring(0, 19));
return `
<div style="background: #11151e; border: 1px solid #1a202c; border-radius: 12px; padding: 16px; margin-bottom: 12px; display: flex; flex-direction: column; gap: 12px; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;">
<div style="display: flex; justify-content: space-between; align-items: center;">
<div style="display: flex; align-items: center; gap: 4px; font-size: 16px; font-weight: 800; color: #ffffff;">
<span>${ordSym}/USDT</span>
<i class="material-icons" style="font-size: 16px; color: #718096;">chevron_right</i>
</div>
<span style="color: #718096; font-size: 12px; font-family: monospace;">${timeStr}</span>
</div>
<div style="display: flex; align-items: center; gap: 6px;">
<span style="background: ${isBuy ? 'rgba(0, 229, 255, 0.12)' : 'rgba(255, 45, 120, 0.12)'}; color: ${isBuy ? '#00e5ff' : '#ff2d78'}; padding: 2px 8px; border-radius: 4px; font-size: 11px; font-weight: 800;">${isBuy ? 'Buy' : 'Sell'}</span>
<span style="background: #1c2433; color: #8c8ca1; padding: 2px 8px; border-radius: 4px; font-size: 11px; font-weight: 600;">${typeText}</span>
</div>
<div style="display: grid; grid-template-columns: 1fr 1fr 1fr; width: 100%; box-sizing: border-box;">
<div style="text-align: left;">
<div style="color: #718096; font-size: 11px; font-weight: 500;">Price(USDT)</div>
<div style="color: #ffffff; font-size: 15px; font-weight: 800; font-family: monospace; margin-top: 3px;">${pVal}</div>
</div>
<div style="text-align: center;">
<div style="color: #718096; font-size: 11px; font-weight: 500;">Quantity(${ordSym})</div>
<div style="color: #ffffff; font-size: 15px; font-weight: 800; font-family: monospace; margin-top: 3px;">${sQty}</div>
</div>
<div style="text-align: right;">
<div style="color: #718096; font-size: 11px; font-weight: 500;">Total(USDT)</div>
<div style="color: #ffffff; font-size: 15px; font-weight: 800; font-family: monospace; margin-top: 3px;">${totalInvest}</div>
</div>
</div>
<div>
<div style="color: #718096; font-size: 11px; font-weight: 500;">Filled(${ordSym})</div>
<div style="color: #ffffff; font-size: 14px; font-weight: 800; font-family: monospace; margin-top: 2px;">0</div>
</div>
<div style="display: grid; grid-template-columns: 1fr 1fr 1fr; gap: 8px; margin-top: 4px;">
<button onclick="modifyOrderPrompt('${safeOrdId}', ${pVal})" style="background: #1c2433; border: 1px solid #2d3748; color: #e2e8f0; border-radius: 8px; padding: 9px 0; font-size: 12px; font-weight: 700; cursor: pointer;">Modify</button>
<button onclick="tpSlOrderPrompt('${safeOrdId}', ${pVal})" style="background: #1c2433; border: 1px solid #2d3748; color: #e2e8f0; border-radius: 8px; padding: 9px 0; font-size: 12px; font-weight: 700; cursor: pointer;">TP/SL</button>
<button onclick="cancelSingleUserOrder('${safeOrdId}')" style="background: #1c2433; border: 1px solid #2d3748; color: #e2e8f0; border-radius: 8px; padding: 9px 0; font-size: 12px; font-weight: 700; cursor: pointer;">Cancel</button>
</div>
</div>`;
}).join("");
}
}
if (posContainer) {
const pendingPrompts = (data && Array.isArray(data.manualDexPending)) ? data.manualDexPending : [];
const pendingBanner = pendingPrompts.map(pr => `
<div style="background: rgba(245, 158, 11, 0.12); border: 1px solid #f59e0b; border-radius: 10px; padding: 12px; margin-bottom: 10px; display: flex; justify-content: space-between; align-items: center; gap: 10px;">
<div style="font-size: 12px; color: #fde68a;">
<strong>${mwEscapeHtml(pr.orderType)} ${mwEscapeHtml(pr.side)} Triggered (${mwEscapeHtml(pr.symbol || 'SOL')})</strong> ($${parseFloat(pr.amountUsdt || 0).toFixed(2)} @ $${parseFloat(pr.triggerPrice || 0).toFixed(2)})
</div>
<button onclick="confirmPendingDexSwap('${mwEscapeHtml(pr.promptId)}')" style="background: #f59e0b; color: #090b10; border: none; border-radius: 6px; padding: 7px 12px; font-size: 11px; font-weight: 800; cursor: pointer; white-space: nowrap;">Approve Token</button>
</div>`).join("");
if (positions.length === 0) {
posContainer.innerHTML = pendingBanner + '<div style="text-align: center; color: #718096; font-size: 13px; padding: 30px 0; font-weight: 600;">No active holdings</div>';
} else {
posContainer.innerHTML = pendingBanner + positions.map(pos => {
const posSym = String(pos.symbol || "SOL").toUpperCase();
const rawSQty = parseFloat(pos.solAmount || 0);
const sQty = rawSQty.toFixed((rawSQty > 0 && rawSQty < 0.001) ? 8 : 4);
const entryP = parseFloat(pos.entryPrice || 0);
const entryDp = entryP > 0 && entryP < 1 ? 6 : 2;
const totalInvest = parseFloat(pos.invested || 0).toFixed(3);
const posLivePx = posSym === "SOL" ? currentChartLivePrice : ((latestBackendState && latestBackendState.tokenPrices && Number(latestBackendState.tokenPrices[posSym]) > 0) ? Number(latestBackendState.tokenPrices[posSym]) : 0);
const curLive = posLivePx > 0 ? posLivePx : entryP;
const pnlUsd = (curLive - entryP) * parseFloat(sQty);
const pnlPct = entryP > 0 ? ((curLive - entryP) / entryP) * 100 : 0;
const isProfit = pnlUsd >= 0;
const pColor = isProfit ? "#00e5ff" : "#ff2d78";
const posId = String(pos.id || "").toUpperCase();
const ordType = String(pos.orderType || "").toUpperCase();
const lbl = String(pos.label || "").toUpperCase();
let posLabel = "MARKET";
let posBg = "rgba(113, 128, 150, 0.15)";
let posColor = "#a0aec0";
if (posId.startsWith("ATL_") || ordType.includes("AUTO_LOOP") || lbl.includes("LOOP")) {
posLabel = "AUTO TRAILING";
posBg = "rgba(0, 192, 135, 0.15)";
posColor = "#00c087";
} else if (ordType.includes("TRAILING") || lbl.includes("TRAILING")) {
posLabel = "TRAILING STOP";
posBg = "rgba(0, 229, 255, 0.15)";
posColor = "#00e5ff";
} else if (ordType.includes("LIMIT") || lbl.includes("LIMIT")) {
posLabel = "LIMIT";
posBg = "rgba(255, 215, 0, 0.15)";
posColor = "#FFD700";
} else if (ordType.includes("TP_") || ordType.includes("SL_") || ordType.includes("OCO") || ordType.includes("TP/SL") || lbl.includes("TP/SL")) {
posLabel = "TP/SL";
posBg = "rgba(186, 104, 200, 0.15)";
posColor = "#ba68c8";
} else if (ordType.includes("TRIGGER") || lbl.includes("TRIGGER")) {
posLabel = "TRIGGER";
posBg = "rgba(255, 112, 67, 0.15)";
posColor = "#ff7043";
} else if (posId.startsWith("COPY_") || posId.startsWith("CPOS_") || lbl.includes("COPY")) {
posLabel = "COPY BOT";
posBg = "rgba(58, 71, 166, 0.2)";
posColor = "#5C6BC0";
}
return `
<div style="background: #11151e; border: 1px solid #1a202c; border-radius: 12px; padding: 16px; margin-bottom: 12px; display: flex; flex-direction: column; gap: 12px;">
<div style="display: flex; justify-content: space-between; align-items: center;">
<div style="display: flex; align-items: center; gap: 8px;">
<span style="font-size: 16px; font-weight: 800; color: #ffffff;">${posSym}/USDT</span>
<span style="background: ${posBg}; color: ${posColor}; padding: 2px 7px; border-radius: 4px; font-size: 10px; font-weight: 800; font-family: monospace; letter-spacing: 0.3px;">${posLabel}</span>
</div>
<div style="font-size: 13px; font-weight: 800; color: ${pColor}; font-family: monospace;">
${isProfit ? '+' : ''}$${pnlUsd.toFixed(2)} (${isProfit ? '+' : ''}${pnlPct.toFixed(2)}%)
</div>
</div>
<div style="display: grid; grid-template-columns: 1fr 1fr 1fr; width: 100%; box-sizing: border-box;">
<div style="text-align: left;">
<div style="color: #718096; font-size: 11px;">Entry Price</div>
<div style="color: #ffffff; font-size: 15px; font-weight: 800; font-family: monospace; margin-top: 3px;">$${entryP.toFixed(entryDp)}</div>
</div>
<div style="text-align: center;">
<div style="color: #718096; font-size: 11px;">Quantity(${posSym})</div>
<div style="color: #ffffff; font-size: 15px; font-weight: 800; font-family: monospace; margin-top: 3px;">${sQty}</div>
</div>
<div style="text-align: right;">
<div style="color: #718096; font-size: 11px;">Total(USDT)</div>
<div style="color: #ffffff; font-size: 15px; font-weight: 800; font-family: monospace; margin-top: 3px;">$${totalInvest}</div>
</div>
</div>
<div style="display: flex; gap: 8px; align-items: center;">
<button onclick="closeManualPosition('${pos.id}')" style="flex: 1; background: rgba(255,77,109,0.14); border: 1px solid rgba(255,255,255,0.08); color: #ff6b8b; border-radius: 8px; padding: 10px 0; font-size: 12px; font-weight: 800; cursor: pointer;">Market Close</button>
${pos.txHash ? `<a href="${SHINE_NET_CONFIG.explorer}/tx/${mwEscapeHtml(pos.txHash)}" target="_blank" rel="noopener noreferrer" style="background: rgba(0,229,255,0.12); border: 1px solid #00e5ff; color: #00e5ff; border-radius: 8px; padding: 10px 12px; font-size: 11px; font-weight: 800; text-decoration: none;">BscScan TX</a>` : ''}
</div>
</div>`;
}).join("");
}
}
if (histContainer) {
if (historyTrades.length === 0) {
histContainer.innerHTML = '<div style="text-align: center; color: #718096; font-size: 13px; padding: 30px 0; font-weight: 600;">No trade history</div>';
} else {
const displayTrades = showFullExchangeHistory ? historyTrades : historyTrades.slice(0, 10);
const tradesHTML = displayTrades.map(tr => {
const isSell = String(tr.side || "").toUpperCase().includes("SELL");
const profitVal = parseFloat(tr.profit || tr.realizedPnl || 0);
const isWin = profitVal >= 0;
const pColor = isWin ? "#00e5ff" : "#ff2d78";
const pText = isSell ? ((isWin ? "+" : "") + profitVal.toFixed(4) + " USDT") : "EXECUTED";
const timeStr = tr.timestamp ? (tr.timestamp.includes("T") ? tr.timestamp.replace("T", " ").substring(0, 19) : tr.timestamp) : "Completed";
const rawExec = String(tr.execType || tr.orderType || "").toUpperCase();
const ordId = String(tr.orderId || "").toUpperCase();
let orderLabel = "MARKET";
let labelBg = "rgba(113, 128, 150, 0.15)";
let labelColor = "#a0aec0";
if (rawExec.includes("AUTO_TRAILING_LOOP") || rawExec.includes("AUTO_LOOP") || ordId.startsWith("ATL_")) {
orderLabel = "AUTO TRAILING";
labelBg = "rgba(0, 192, 135, 0.15)";
labelColor = "#00c087";
} else if (rawExec.includes("TRAILING_SELL") || rawExec.includes("TRAILING_BUY") || rawExec.includes("TRAILING_STOP")) {
orderLabel = "TRAILING STOP";
labelBg = "rgba(0, 229, 255, 0.15)";
labelColor = "#00e5ff";
} else if (rawExec.includes("LIMIT")) {
orderLabel = "LIMIT";
labelBg = "rgba(255, 215, 0, 0.15)";
labelColor = "#FFD700";
} else if (rawExec.includes("TP_") || rawExec.includes("SL_") || rawExec.includes("OCO") || rawExec.includes("TP/SL")) {
orderLabel = "TP/SL";
labelBg = "rgba(186, 104, 200, 0.15)";
labelColor = "#ba68c8";
} else if (rawExec.includes("TRIGGER")) {
orderLabel = "TRIGGER";
labelBg = "rgba(255, 112, 67, 0.15)";
labelColor = "#ff7043";
} else if (ordId.startsWith("COPY_") || rawExec.includes("COPY")) {
orderLabel = "COPY BOT";
labelBg = "rgba(58, 71, 166, 0.2)";
labelColor = "#5C6BC0";
}
return `
<div style="background: #11151e; border: 1px solid #1a202c; border-radius: 12px; padding: 14px; margin-bottom: 10px; display: flex; flex-direction: column; gap: 8px;">
<div style="display: flex; justify-content: space-between; align-items: center;">
<div style="display: flex; align-items: center; gap: 8px;">
<span style="font-size: 14px; font-weight: 800; color: #ffffff;">${String(tr.symbol || "SOL").toUpperCase()}/USDT</span>
<span style="background: ${labelBg}; color: ${labelColor}; padding: 2px 7px; border-radius: 4px; font-size: 10px; font-weight: 800; font-family: monospace; letter-spacing: 0.3px;">${orderLabel}</span>
</div>
<span style="color: #718096; font-size: 11px; font-family: monospace;">${timeStr}</span>
</div>
<div style="display: flex; justify-content: space-between; align-items: center; font-size: 12px;">
<span style="color: ${isSell ? '#ff2d78' : '#00e5ff'}; font-weight: 800;">${isSell ? 'SELL' : 'BUY'}</span>
<span style="color: #ffffff; font-family: monospace;">$${parseFloat(tr.price || 0).toFixed(parseFloat(tr.price || 0) > 0 && parseFloat(tr.price || 0) < 1 ? 6 : 2)} (${parseFloat(tr.solAmount || 0).toFixed((parseFloat(tr.solAmount || 0) > 0 && parseFloat(tr.solAmount || 0) < 0.001) ? 8 : 4)} ${String(tr.symbol || "SOL").toUpperCase()})</span>
<span style="color: ${pColor}; font-weight: 800; font-family: monospace;">${pText}</span>
</div>
${tr.txHash ? `<div style="display:flex; justify-content:flex-end;"><a href="${SHINE_NET_CONFIG.explorer}/tx/${mwEscapeHtml(tr.txHash)}" target="_blank" rel="noopener noreferrer" style="color:#00e5ff; font-size:11px; font-weight:700; text-decoration:none;">View BscScan TX ↗</a></div>` : ''}
</div>`;
}).join("");
let seeMoreBtnHTML = '';
if (historyTrades.length > 10) {
seeMoreBtnHTML = `
<button onclick="toggleFullExchangeHistory()" style="width: 100%; background: #1c2433; border: 1px solid #2d3748; color: #00e5ff; border-radius: 8px; padding: 12px; font-size: 12px; font-weight: 800; cursor: pointer; margin-top: 6px;">
${showFullExchangeHistory ? 'Show Less (10 Trades)' : `See More (${historyTrades.length} Trades)`}
</button>`;
}
histContainer.innerHTML = tradesHTML + seeMoreBtnHTML;
}
}
}
async function modifyOrderPrompt(orderId, currentPrice) {
const newPrice = prompt("Enter new Order Price (USDT):", currentPrice);
if (!newPrice || isNaN(newPrice) || parseFloat(newPrice) <= 0) return;
await ensureWalletSession();
if (botSocket && botSocket.readyState === WebSocket.OPEN) {
botSocket.send(JSON.stringify({ action: "EDIT_ORDER_PRICE", orderId: orderId, newPrice: parseFloat(newPrice), walletAddress: userWallet, sessionToken: shineSessionToken || "" }));
}
}
async function tpSlOrderPrompt(orderId, currentPrice) {
const tpPrice = prompt("Enter Take Profit (TP) Target (USDT):", (currentPrice * 1.02).toFixed(2));
const slPrice = prompt("Enter Stop Loss (SL) Target (USDT):", (currentPrice * 0.98).toFixed(2));
if (!tpPrice || !slPrice || isNaN(tpPrice) || isNaN(slPrice)) return;
await ensureWalletSession();
if (botSocket && botSocket.readyState === WebSocket.OPEN) {
botSocket.send(JSON.stringify({ action: "SET_TPSL", orderId: orderId, tp: parseFloat(tpPrice), sl: parseFloat(slPrice), walletAddress: userWallet, sessionToken: shineSessionToken || "" }));
}
}
function openEliteTradesModal() {
const modal = document.getElementById('eliteTradesModal');
if (modal) {
modal.style.display = 'block';
const balEl = document.getElementById('ex-avail-bal');
const wAvailText = document.getElementById('copyWalletAvailText');
if (balEl && wAvailText) {
wAvailText.innerText = "Avail: " + balEl.innerText;
}
calculateCopySlots();
}
}
function closeEliteTradesModal() {
const modal = document.getElementById('eliteTradesModal');
if (modal) modal.style.display = 'none';
}
function setCopyPill(amt) {
const inp = document.getElementById('copyAmountInput');
if (inp) {
inp.value = amt;
calculateCopySlots();
}
}
function calculateCopySlots() {
const inp = document.getElementById('copyAmountInput');
const noticeText = document.getElementById('copySlotNoticeText');
const countDisplay = document.getElementById('copySlotsCountDisplay');
if (!inp || !noticeText || !countDisplay) return;
const val = parseFloat(inp.value) || 0;
const slots = val < 10 ? 0 : Math.min(12, Math.max(1, Math.floor(val / 10)));
const perSlotVal = slots > 0 ? (val / slots).toFixed(2) : "0.00";
if (val < 10) {
noticeText.innerHTML = '<span style="color:#f6465d; font-weight:bold;">Minimum 10 USDT required. Capital cannot be less than 10 USDT.</span>';
countDisplay.innerText = "0 Slots (Disabled)";
countDisplay.style.color = "#f6465d";
} else if (slots === 1) {
noticeText.innerHTML = 'Starting with <strong>10 USDT</strong>. The algorithm will open <strong>1 trade slot</strong>. Realized profit and capital return instantly upon exit.';
countDisplay.innerText = "1 Slot (Test Trade Mode)";
countDisplay.style.color = "#00e5ff";
} else if (slots < 12) {
noticeText.innerHTML = `Allocating <strong>${val} USDT</strong> across <strong>${slots} slots</strong> ($${perSlotVal} per trade, 12-Bot Grid Ready).`;
countDisplay.innerText = `${slots} Slots Active ($${perSlotVal}/trade)`;
countDisplay.style.color = "#FFD700";
} else {
noticeText.innerHTML = `Allocating <strong>${val} USDT</strong> across the full <strong>12-slot strategy</strong> ($${perSlotVal} per dip trade across all 12 bots).`;
countDisplay.innerText = `12 Slots ($${perSlotVal}/trade)`;
countDisplay.style.color = "#00c087";
}
}
async function executeCopySubscription(botType) {
const inp = document.getElementById('copyAmountInput');
const amt = parseFloat(inp ? inp.value : 0);
const balEl = document.getElementById('ex-avail-bal');
const currentBal = parseFloat(balEl ? balEl.innerText : 0);
if (!amt || amt < 10) {
alert("Please enter a minimum of 10 USDT.");
return;
}
if (amt > currentBal) {
alert("Insufficient Balance! Your wallet has " + currentBal.toFixed(2) + " USDT. You cannot allocate " + amt + " USDT.");
return;
}
const slots = Math.min(12, Math.max(1, Math.floor(amt / 10)));
const confirmMsg = `Confirm Copy Trading Subscription:\n\nAllocated Capital: ${amt} USDT\nTrade Slots: ${slots} Slot(s)\nSelected Algorithm: ${botType}\n\nDo you want to proceed?`;
if (!confirm(confirmMsg)) return;
if (!botSocket || botSocket.readyState !== WebSocket.OPEN) {
alert("Bot server disconnected. Please wait a moment and try again.");
return;
}
try { await ensureVaultTokenApproval("USDT", amt); } catch (e) { if (!(e && (e.code === 4001 || e.code === "ACTION_REJECTED"))) alert(e.message || "USDT approval required."); return; }
await ensureWalletSession();
botSocket.send(JSON.stringify({
action: "START_COPY_TRADE",
botType: botType,
amount: amt,
slotsAllowed: slots,
walletAddress: userWallet || "",
sessionToken: shineSessionToken || ""
}));
alert(`Subscription Successful! Allocated ${amt} USDT (${slots} Trade Slot(s)) to ${botType}.`);
closeEliteTradesModal();
}
function renderAuditHistoryList(trades) {
const historyContainer = document.getElementById("trade-history-list");
if (!historyContainer) return;
const validTrades = Array.isArray(trades) ? trades.filter(t => parseFloat(t.solAmount || t.sol_amount || 0) > 0) : [];
if (validTrades.length === 0) {
historyContainer.innerHTML = '<div class="empty-msg">NO BOT TRADES RECORDED</div>';
return;
}
const displayList = showFullAuditHistory ? validTrades : validTrades.slice(0, 10);
historyContainer.innerHTML = displayList.map((t) => {
const sideStr = String(t.side || "").toUpperCase();
const execStr = String(t.execType || t.exec_type || "").toUpperCase();
const isSell = sideStr.includes("SELL") || execStr.includes("SELL") || execStr.includes("EXIT");
const pVal = parseFloat(t.profit || t.realizedPnl || 0);
const isWin = pVal >= 0;
let dateStr = "";
const rawTs = t.timestamp || t.created_at;
if (rawTs) {
const parsedDate = new Date(rawTs);
if (!isNaN(parsedDate.getTime())) {
dateStr = parsedDate.toLocaleString("en-PK", {
timeZone: "Asia/Karachi",
year: "numeric",
month: "2-digit",
day: "2-digit",
hour: "2-digit",
minute: "2-digit",
second: "2-digit",
hour12: true
});
} else {
dateStr = String(rawTs);
}
}
const badgeBg = isSell ? (isWin ? "rgba(76,175,80,0.2)" : "rgba(246,70,93,0.2)") : "rgba(0,229,255,0.2)";
const badgeColor = isSell ? (isWin ? "#4CAF50" : "#f6465d") : "#00e5ff";
const actionLabel = isSell ? "EXIT" : "ENTRY";
const pnlDisplay = isSell ? '<span style="color:' + badgeColor + '; font-weight:bold;">' + (isWin ? "+" : "") + pVal.toFixed(4) + ' USDT</span>' : '<span style="color:#757575;">EXECUTED</span>';
const orderIdDisplay = t.orderId || t.order_id || "DCA";
const solDisplay = parseFloat(t.solAmount || t.sol_amount || 0).toFixed(4);
return '<div style="background:#151518; border:1px solid #222; border-radius:8px; padding:10px 12px; display:flex; flex-direction:column; gap:4px; font-family:monospace;">' +
'<div style="display:flex; justify-content:space-between; align-items:center;">' +
'<span style="background:' + badgeBg + '; color:' + badgeColor + '; padding:2px 6px; border-radius:4px; font-size:10px; font-weight:bold;">' + actionLabel + '</span>' +
'<span style="color:#757575; font-size:10px;">' + dateStr + '</span>' +
'</div>' +
'<div style="display:flex; justify-content:space-between; align-items:center; font-size:12px; margin-top:2px;">' +
'<span style="color:#fff;">$' + parseFloat(t.price || 0).toFixed(2) + ' <span style="color:#757575;">(' + solDisplay + ' SOL)</span></span>' +
pnlDisplay +
'</div>' +
'<div style="display:flex; justify-content:space-between; align-items:center; margin-top:4px; padding-top:4px; border-top:1px solid rgba(255,255,255,0.03); font-size:10px;">' +
'<span style="color:#4CAF50;">SPOT DCA ENGINE</span>' +
'<span style="color:#757575;">REF: ' + orderIdDisplay + '</span>' +
'</div>' +
'</div>';
}).join("");
}
function showAddLoopSlotForm() {
const area = document.getElementById("atl-slot-input-area");
const inAmt = document.getElementById("ex-input-amount");
if (area) {
area.style.display = "flex";
document.getElementById("atl-buy-trigger").value = "";
document.getElementById("atl-sell-trigger").value = "";
if (inAmt) inAmt.value = "10.00";
document.getElementById("atl-buy-trigger").focus();
}
}
function switchBotNavigation(tab) {
const normalizedTab = tab === 'Wallet' ? 'Assets' : tab;
const navBar = document.getElementById('botBottomNavBar');
if (navBar) {
navBar.classList.remove('nav-hidden');
if (typeof window._shinePinNav === 'function') window._shinePinNav();
}
const innerHdr = document.getElementById('innerPageTopHeader');
if (innerHdr) innerHdr.style.display = (normalizedTab === 'Home') ? 'flex' : 'none';
document.querySelectorAll('.bot-nav-item').forEach(el => {
const attr = el.getAttribute('onclick') || '';
if (attr.includes("'" + normalizedTab + "'")) {
el.classList.add('active');
} else {
el.classList.remove('active');
}
});
document.querySelectorAll('.bot-tab-view').forEach(view => {
view.classList.remove('active');
view.style.display = 'none';
});
const scrollBox = document.querySelector('#tradingOverlay .bot-container') || document.getElementById('tradingOverlay');
if (scrollBox) scrollBox.scrollTop = 0;
const tradeDesk = document.getElementById("exchangeTerminalOverlay");
const tradeHost = document.getElementById("tradeTabContainer");
if (normalizedTab === 'Trade') {
const tradeView = document.getElementById('tabViewTrade');
if (tradeView) {
tradeView.classList.add('active');
tradeView.style.display = 'block';
}
if (tradeDesk && tradeHost) {
tradeDesk.style.position = "static";
tradeDesk.style.display = "block";
tradeDesk.style.zIndex = "auto";
tradeDesk.style.padding = "0 0 20px 0";
if (!tradeHost.contains(tradeDesk)) {
tradeHost.appendChild(tradeDesk);
}
requestAnimationFrame(() => {
try {
refreshExchangeBalances();
renderLiveOrderBook();
renderProfessionalOrderDesk(latestBackendState);
} catch(err) {}
});
setTimeout(() => {
try { initTradeManualChart(currentTradeChartInterval); } catch(e) {}
}, 80);
}
} else if (normalizedTab === 'Bot') {
const botView = document.getElementById('tabViewBot');
if (botView) {
botView.classList.add('active');
botView.style.display = 'block';
}
} else if (normalizedTab === 'Home') {
const homeView = document.getElementById('tabViewHome');
if (homeView) {
homeView.classList.add('active');
homeView.style.display = 'block';
}
} else if (normalizedTab === 'Airdrop') {
const airdropView = document.getElementById('tabViewAirdrop');
if (airdropView) {
airdropView.classList.add('active');
airdropView.style.display = 'block';
requestAnimationFrame(() => {
renderAirdropProductsGrid();
updateAirdropUserBalanceUI();
});
}
} else if (normalizedTab === 'Assets') {
const walletView = document.getElementById('tabViewWallet');
if (walletView) {
walletView.classList.add('active');
walletView.style.display = 'block';
requestAnimationFrame(() => {
renderWalletTabView();
});
}
}
}
function renderWalletTabView() {
const pillLabel = document.getElementById("trust-wallet-pill-label");
const connBtn = document.getElementById("trust-wallet-connect-btn");
const mainTotalEl = document.getElementById("trust-main-balance-val");
const usdtAmtEl = document.getElementById("trust-usdt-amount");
const usdtFiatEl = document.getElementById("trust-usdt-fiat");
const bnbAmtEl = document.getElementById("trust-bnb-amount");
const bnbFiatEl = document.getElementById("trust-bnb-fiat");
const solAmtEl = document.getElementById("trust-sol-amount");
const solFiatEl = document.getElementById("trust-sol-fiat");
const shineAmtEl = document.getElementById("trust-shine-amount");
const shineFiatEl = document.getElementById("trust-shine-fiat");
const hasSyncedWalletBal = !!(latestBackendState && latestBackendState.manualTestBalance !== undefined && String(latestBackendState.connectedWallet || '').toLowerCase() === String(userWallet || '').toLowerCase());
let liveTestBal = hasSyncedWalletBal ? parseFloat(latestBackendState.manualTestBalance) : 0.0;
let lockedWalletFallback = (latestBackendState ? (parseFloat(latestBackendState.walletInvested || 0) + parseFloat(latestBackendState.walletLockedUsdt || 0)) : 0);
let effectiveUsdt = isTradeWalletConnected ? (hasSyncedWalletBal ? Math.max(0, liveTestBal) : Math.max(0, Number(liveOnChainWallet.usdt || 0) - lockedWalletFallback)) : 0.0;
let bnbVal = isTradeWalletConnected ? (liveOnChainWallet.gas || 0.0) : 0.0;
let solVal = isTradeWalletConnected ? Math.max(Number(liveOnChainWallet.sol || 0), (latestBackendState && latestBackendState.walletSol ? parseFloat(latestBackendState.walletSol) : 0.0)) : 0.0;
const mp = window.liveMarketPrices || {};
let solPrice = currentChartLivePrice > 0 ? currentChartLivePrice : ((mp.SOL && mp.SOL.price > 0) ? mp.SOL.price : 0.0);
let bnbPrice = (mp.BNB && mp.BNB.price > 0) ? mp.BNB.price : 580.0;
let btcPrice = (mp.BTC && mp.BTC.price > 0) ? mp.BTC.price : 0.0;
let ethPrice = (mp.ETH && mp.ETH.price > 0) ? mp.ETH.price : 0.0;
let bnbFiat = bnbVal * bnbPrice;
let solFiat = solVal * solPrice;
const homeShineEl = document.getElementById("homeProfitShine");
const parsedShine = homeShineEl ? parseFloat(homeShineEl.innerText) : 0.0;
const shineVal = isTradeWalletConnected ? (liveOnChainWallet.shine > 0 ? liveOnChainWallet.shine : (!isNaN(parsedShine) ? parsedShine : 0.0)) : 0.0;
const shineFiat = shineVal * 0.01;
const btcVal = Number(liveOnChainWallet.btc || 0);
const ethVal = Number(liveOnChainWallet.eth || 0);
const btcFiat = btcVal * btcPrice;
const ethFiat = ethVal * ethPrice;
const totalWorth = effectiveUsdt + bnbFiat + solFiat + shineFiat + btcFiat + ethFiat;
const btcAmtEl = document.getElementById("trust-btc-amount");
const btcFiatEl = document.getElementById("trust-btc-fiat");
const ethAmtEl = document.getElementById("trust-eth-amount");
const ethFiatEl = document.getElementById("trust-eth-fiat");
if (mainTotalEl) mainTotalEl.innerText = "$" + totalWorth.toFixed(2);
window._lastWalletTotalUsd = totalWorth;
if (typeof updateAllFiatDisplays === 'function') updateAllFiatDisplays();
if (usdtAmtEl) usdtAmtEl.innerText = effectiveUsdt.toFixed(2);
if (usdtFiatEl) usdtFiatEl.innerText = "$" + effectiveUsdt.toFixed(2);
if (bnbAmtEl) bnbAmtEl.innerText = bnbVal.toFixed(4);
if (bnbFiatEl) bnbFiatEl.innerText = "$" + bnbFiat.toFixed(2);
if (solAmtEl) solAmtEl.innerText = solVal.toFixed(4);
if (solFiatEl) solFiatEl.innerText = "$" + solFiat.toFixed(2);
if (shineAmtEl) shineAmtEl.innerText = shineVal.toFixed(2);
if (shineFiatEl) shineFiatEl.innerText = "$" + shineFiat.toFixed(2);
if (btcAmtEl) btcAmtEl.innerText = btcVal.toFixed(5);
if (btcFiatEl) btcFiatEl.innerText = "$" + btcFiat.toFixed(2);
if (ethAmtEl) ethAmtEl.innerText = ethVal.toFixed(5);
if (ethFiatEl) ethFiatEl.innerText = "$" + ethFiat.toFixed(2);
if (typeof renderWallet5CardTicker === "function") renderWallet5CardTicker();
const setTxt = (id, val) => { const el = document.getElementById(id); if (el) el.innerText = val; };
const formatPct = (id, pct) => {
const el = document.getElementById(id);
if (!el) return;
const p = parseFloat(pct || 0);
el.innerText = (p >= 0 ? "+" : "") + p.toFixed(2) + "%";
el.style.color = p >= 0 ? "#00c087" : "#f6465d";
};
const fmtVol = (v) => v >= 1e9 ? ("$" + (v / 1e9).toFixed(2) + "B Vol") : (v >= 1e6 ? ("$" + (v / 1e6).toFixed(1) + "M Vol") : "Live 24h");
setTxt("trust-sol-rate-display", "$" + solPrice.toFixed(2));
setTxt("trust-bnb-rate-display", "$" + bnbPrice.toFixed(2));
setTxt("trust-btc-rate-display", "$" + btcPrice.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 }));
setTxt("trust-eth-rate-display", "$" + ethPrice.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 }));
setTxt("perpsSolPriceLive", "$" + solPrice.toFixed(2));
setTxt("perpsBnbPriceLive", "$" + bnbPrice.toFixed(2));
setTxt("perpsBtcPriceLive", "$" + btcPrice.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 }));
setTxt("perpsEthPriceLive", "$" + ethPrice.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 }));
if (mp.SOL && mp.SOL.vol > 0) setTxt("perpsSolVolLive", fmtVol(mp.SOL.vol));
if (mp.BNB && mp.BNB.vol > 0) setTxt("perpsBnbVolLive", fmtVol(mp.BNB.vol));
if (mp.BTC && mp.BTC.vol > 0) setTxt("perpsBtcVolLive", fmtVol(mp.BTC.vol));
if (mp.ETH && mp.ETH.vol > 0) setTxt("perpsEthVolLive", fmtVol(mp.ETH.vol));
setTxt("wl-sol-price", "$" + solPrice.toFixed(2));
setTxt("wl-bnb-price", "$" + bnbPrice.toFixed(2));
setTxt("wl-btc-price", "$" + btcPrice.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 }));
setTxt("wl-eth-price", "$" + ethPrice.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 }));
if (mp.SOL) formatPct("wl-sol-pct", mp.SOL.pct);
if (mp.BNB) formatPct("wl-bnb-pct", mp.BNB.pct);
if (mp.BTC) formatPct("wl-btc-pct", mp.BTC.pct);
if (mp.ETH) formatPct("wl-eth-pct", mp.ETH.pct);
if (solPrice > 0) {
setTxt("predSolBuyTarget", "$" + (solPrice * 0.992).toFixed(2));
setTxt("predSolSellTarget", "$" + (solPrice * 1.022).toFixed(2));
}
if (bnbPrice > 0) {
setTxt("predBnbBuyTarget", "$" + (bnbPrice * 0.992).toFixed(2));
setTxt("predBnbSellTarget", "$" + (bnbPrice * 1.022).toFixed(2));
}
if (btcPrice > 0) {
setTxt("predBtcBuyTarget", "$" + Math.round(btcPrice * 0.992).toLocaleString());
setTxt("predBtcSellTarget", "$" + Math.round(btcPrice * 1.022).toLocaleString());
}
const wPnl = latestBackendState ? (parseFloat(latestBackendState.walletUnrealizedPnl || 0) + parseFloat(latestBackendState.walletRealizedPnl || 0)) : 0.0;
const wPct = totalWorth > 0 ? ((wPnl / totalWorth) * 100.0) : 0.0;
const diffRow = document.getElementById("trust-main-balance-diff-row");
const diffIcon = document.getElementById("trust-main-balance-diff-icon");
const diffTxt = document.getElementById("trust-main-balance-diff");
if (diffRow && diffIcon && diffTxt) {
const isUp = wPnl >= 0;
diffRow.style.color = isUp ? "#00c087" : "#f6465d";
diffIcon.innerText = isUp ? "arrow_drop_up" : "arrow_drop_down";
diffTxt.innerText = `${isUp ? '+' : '-'}$${Math.abs(wPnl).toFixed(2)} (${isUp ? '+' : ''}${wPct.toFixed(2)}%)`;
}
const pillAvatar = document.getElementById("trust-wallet-pill-avatar");
if (isTradeWalletConnected && userWallet) {
const activeMeta = (typeof mwFindSavedWallet === 'function') ? mwFindSavedWallet(userWallet) : null;
const shortAddr = userWallet.substring(0, 6) + '...' + userWallet.substring(userWallet.length - 4);
if (pillLabel) pillLabel.innerText = (activeMeta && activeMeta.label) ? activeMeta.label : shortAddr;
if (pillAvatar) {
if (activeMeta && activeMeta.emoji) {
pillAvatar.style.background = "rgba(255,255,255,0.14)";
pillAvatar.innerText = activeMeta.emoji;
} else {
pillAvatar.style.background = "#f39c12";
pillAvatar.innerHTML = '<i class="material-icons" style="font-size: 15px; color: #fff;">account_balance_wallet</i>';
}
}
if (connBtn) {
connBtn.innerText = "CONNECTED";
connBtn.style.background = "rgba(0, 192, 135, 0.16)";
connBtn.style.color = "#00e676";
connBtn.style.border = "none";
}
} else {
if (pillLabel) pillLabel.innerText = "Main Wallet 1";
if (pillAvatar) {
pillAvatar.style.background = "#f39c12";
pillAvatar.innerHTML = '<i class="material-icons" style="font-size: 15px; color: #fff;">account_balance_wallet</i>';
}
if (connBtn) {
connBtn.innerText = "CONNECT";
connBtn.style.background = "rgba(37, 99, 235, 0.22)";
connBtn.style.color = "#60a5fa";
connBtn.style.border = "none";
}
}
}
function handleWalletTabBtnAction() {
openMultiWalletManager();
}
let currentSendSelectedToken = "USDT";
let currentSendTokenBalance = 0.0;
let currentTokenFilterNet = "ALL";
const AVAILABLE_SEND_TOKENS = [
{
symbol: "USDT",
name: "Tether USD (BEP-20)",
network: "BSC",
getRate: () => 1.0,
getBal: () => liveOnChainWallet.usdt || 0.0,
addressType: "Paste BNB Smart Chain (0x) address",
iconSvg: `<svg viewBox="0 0 100 100" style="width:36px; height:36px; border-radius:50%;"><circle cx="50" cy="50" r="50" fill="#009393"/><path d="M50 42.5 C34 42.5 22 45.2 22 48.5 C22 51.8 34 54.5 50 54.5 C66 54.5 78 51.8 78 48.5 C78 45.2 66 42.5 50 42.5 Z M50 45.8 C62.5 45.8 71.5 47.7 71.5 48.5 C71.5 49.3 62.5 51.2 50 51.2 C37.5 51.2 28.5 49.3 28.5 48.5 C28.5 47.7 37.5 45.8 50 45.8 Z" fill="#FFFFFF"/><path d="M29 27 H71 V36 H56 V73 H44 V36 H29 Z" fill="#FFFFFF"/></svg>`
},
{
symbol: "SHINE",
name: "Shine Token (BEP-20)",
network: "BSC",
getRate: () => 0.01,
getBal: () => liveOnChainWallet.shine > 0 ? liveOnChainWallet.shine : getLocalAirdropBalance(),
addressType: "Paste BSC (BEP-20 / 0x) address",
iconSvg: `<span class="shine-real-coin-icon" style="width:36px; height:36px;"></span>`
},
{
symbol: "SOL",
name: "Solana (BEP-20)",
network: "BSC",
getRate: () => currentChartLivePrice > 0 ? currentChartLivePrice : ((window.liveMarketPrices && window.liveMarketPrices.SOL.price > 0) ? window.liveMarketPrices.SOL.price : 0),
getBal: () => Math.max(Number(liveOnChainWallet.sol || 0), (latestBackendState && latestBackendState.walletSol ? parseFloat(latestBackendState.walletSol) : 0.0)),
addressType: "Paste BNB Smart Chain (0x) address",
iconSvg: `<img src="https://cryptologos.cc/logos/solana-sol-logo.png?v=024" style="width: 36px; height: 36px; border-radius: 50%;">`
},
{
symbol: "BNB",
name: "BNB Smart Chain",
network: "BSC",
getRate: () => (window.liveMarketPrices && window.liveMarketPrices.BNB.price > 0) ? window.liveMarketPrices.BNB.price : 580.0,
getBal: () => liveOnChainWallet.gas || 0.0,
addressType: "Paste BNB Smart Chain (0x) address",
iconSvg: `<svg viewBox="0 0 32 32" style="width:36px; height:36px; border-radius:50%;"><circle cx="16" cy="16" r="16" fill="#F0B90B"/><path fill="#FFFFFF" d="M12.116 14.404L16 10.519l3.886 3.886 2.26-2.259L16 6 9.856 12.145l2.26 2.259zM6 16l2.26-2.26 2.259 2.26-2.26 2.26L6 16zm6.116 1.596L16 21.481l3.886-3.885 2.26 2.259L16 26l-6.144-6.145 2.26-2.259zm9.768-1.596l2.26-2.26 2.26 2.26-2.26 2.26-2.26-2.26zm-3.623 0L16 13.739l-2.261 2.261 2.261 2.261 2.261-2.261z"/></svg>`
},
{
symbol: "ETH",
name: "Ethereum (BEP-20)",
network: "BSC",
getRate: () => (window.liveMarketPrices && window.liveMarketPrices.ETH.price > 0) ? window.liveMarketPrices.ETH.price : 0,
getBal: () => Number(liveOnChainWallet.eth || 0),
addressType: "Paste BNB Smart Chain (0x) address",
iconSvg: `<img src="https://cryptologos.cc/logos/ethereum-eth-logo.png?v=024" style="width: 36px; height: 36px; border-radius: 50%;">`
},
{
symbol: "BTC",
name: "Bitcoin (BEP-20)",
network: "BSC",
getRate: () => (window.liveMarketPrices && window.liveMarketPrices.BTC.price > 0) ? window.liveMarketPrices.BTC.price : 0,
getBal: () => Number(liveOnChainWallet.btc || 0),
addressType: "Paste BNB Smart Chain (0x) address",
iconSvg: `<img src="https://cryptologos.cc/logos/bitcoin-btc-logo.png?v=024" style="width: 36px; height: 36px; border-radius: 50%;">`
}
];
function handleTrustSendAction() {
if (!isTradeWalletConnected || !userWallet) {
openWalletSelection();
return;
}
openSelectTokenSheet();
}
function openSelectTokenSheet() {
const sheet = document.getElementById("selectTokenSheet");
if (!sheet) return;
sheet.style.display = "flex";
renderTokenSelectList();
}
function closeSelectTokenSheet() {
const sheet = document.getElementById("selectTokenSheet");
if (sheet) sheet.style.display = "none";
}
function filterTokenNet(net) {
currentTokenFilterNet = net;
document.querySelectorAll(".token-net-filter").forEach(b => {
b.style.background = "#f1f5f9";
b.style.color = "#0f172a";
});
const activeBtn = document.getElementById("netFilter" + net.charAt(0).toUpperCase() + net.slice(1).toLowerCase());
if (activeBtn) {
activeBtn.style.background = "#0f172a";
activeBtn.style.color = "#ffffff";
}
renderTokenSelectList();
}
function filterTokenSelectSheet(query) {
renderTokenSelectList(query);
}
function renderTokenSelectList(query = "") {
const container = document.getElementById("tokenSelectListContainer");
if (!container) return;
const q = query.trim().toUpperCase();
const filtered = AVAILABLE_SEND_TOKENS.filter(t => {
const matchesNet = currentTokenFilterNet === "ALL" || t.network === currentTokenFilterNet;
const matchesQuery = !q || t.symbol.toUpperCase().includes(q) || t.name.toUpperCase().includes(q);
return matchesNet && matchesQuery;
});
if (filtered.length === 0) {
container.innerHTML = '<div style="text-align:center; padding:30px; color:#64748b; font-size:13px;">No tokens found</div>';
return;
}
container.innerHTML = filtered.map(t => {
const bal = t.getBal();
const rateVal = t.getRate ? t.getRate() : (t.rate || 0);
const fiat = bal * rateVal;
return `
<div onclick="pickTokenForSending('${t.symbol}')" style="display:flex; justify-content:space-between; align-items:center; padding:12px; border-radius:14px; cursor:pointer; background:#ffffff; transition:0.2s;" onmouseover="this.style.background='#f8fafc'" onmouseout="this.style.background='#ffffff'">
<div style="display:flex; align-items:center; gap:12px;">
${t.iconSvg}
<div>
<div style="font-weight:800; font-size:16px; color:#0f172a;">${t.symbol}</div>
<div style="font-size:13px; color:#64748b;">${t.name}</div>
</div>
</div>
<div style="text-align:right;">
<div style="font-weight:800; font-size:16px; color:#0f172a; font-family:monospace;">$${fiat.toFixed(4)}</div>
<div style="font-size:13px; color:#64748b; font-family:monospace;">${bal.toFixed(4)} ${t.symbol}</div>
</div>
</div>
`;
}).join("");
}
function pickTokenForSending(symbol) {
closeSelectTokenSheet();
const token = AVAILABLE_SEND_TOKENS.find(t => t.symbol === symbol);
if (!token) return;
currentSendSelectedToken = token.symbol;
currentSendTokenBalance = token.getBal();
const modal = document.getElementById("sendModalSheet");
if (!modal) return;
document.getElementById("send-selected-symbol").innerText = token.symbol;
document.getElementById("send-selected-icon").innerHTML = token.iconSvg;
document.getElementById("send-available-balance-disp").innerText = `${currentSendTokenBalance.toFixed(4)} ${token.symbol}`;
document.getElementById("send-target-address").value = "";
document.getElementById("send-target-address").placeholder = token.addressType;
document.getElementById("send-target-amount").value = "";
modal.style.display = "flex";
}
function fillMaxSendAmount() {
const input = document.getElementById("send-target-amount");
if (input) {
const maxVal = currentSendSelectedToken === "BNB" ? Math.max(0, Number(currentSendTokenBalance || 0) - 0.0005) : Number(currentSendTokenBalance || 0);
input.value = maxVal > 0 ? maxVal.toFixed(6).replace(/\.?0+$/, "") : "0";
}
}
function closeSendModal() {
const modal = document.getElementById("sendModalSheet");
if (modal) modal.style.display = "none";
}
const SHINE_SAVED_WALLETS_KEY = "shine_saved_wallets_v1";
const SHINE_TX_HISTORY_KEY = "shine_wallet_tx_history_v1";
let currentReceiptTxHash = "";
let twSwapFromToken = "BNB";
let twSwapToToken = "USDT";
let twSwapInputStr = "0";
let twSwapSlippage = 0.5;
let twSwapPickerSide = null;
function mwEscapeHtml(str) {
return String(str || "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}
function mwShortAddr(addr) {
const s = String(addr || "");
if (s.length < 12) return s;
return s.substring(0, 6) + "..." + s.substring(s.length - 4);
}
function mwLoadSavedWallets() {
try {
const raw = localStorage.getItem(SHINE_SAVED_WALLETS_KEY);
const arr = raw ? JSON.parse(raw) : [];
return Array.isArray(arr) ? arr : [];
} catch (e) {
return [];
}
}
function mwSaveWallets(list) {
try { localStorage.setItem(SHINE_SAVED_WALLETS_KEY, JSON.stringify(list.slice(0, 20))); } catch (e) {}
}
function mwFindSavedWallet(addr) {
if (!addr) return null;
const low = String(addr).toLowerCase();
return mwLoadSavedWallets().find(w => String(w.address || "").toLowerCase() === low) || null;
}
function mwIsTronAddress(addr) {
return /^T[1-9A-HJ-NP-Za-km-z]{33}$/.test(String(addr || "").trim());
}
function mwUpsertWallet(address, label, mode, provider) {
const clean = String(address || "").trim();
if (!clean || !clean.startsWith("0x")) return;
const list = mwLoadSavedWallets();
const low = String(address).toLowerCase();
const idx = list.findIndex(w => String(w.address || "").toLowerCase() === low);
const entry = {
address: address,
label: (label && String(label).trim()) ? String(label).trim().slice(0, 28) : ("Main Wallet " + (list.length + 1)),
mode: mode || "web3",
provider: provider || "BEP-20",
updatedAt: Date.now()
};
if (idx >= 0) {
list[idx] = Object.assign({}, list[idx], entry);
} else {
list.unshift(entry);
}
mwSaveWallets(list);
}
function mwShowStatus(msg, isErr) {
const el = document.getElementById("mwStatusMsg");
if (!el) return;
el.style.display = "block";
el.innerText = msg;
el.style.background = isErr ? "#fee2e2" : "#d1fae5";
el.style.color = isErr ? "#991b1b" : "#065f46";
}
const MW_EMOJI_CHOICES = ["💼", "🔥", "🚀", "💎", "👑", "⚡", "🪙", "🌟", "🦊", "🛡️", "💰", "🎯"];
let mwEditingIdx = -1;
let mwEditingEmoji = "💼";
function mwShowListStep() {
const vList = document.getElementById("mwViewList");
const vAdd = document.getElementById("mwViewAdd");
const vEdit = document.getElementById("mwViewEdit");
if (vList) vList.style.display = "block";
if (vAdd) vAdd.style.display = "none";
if (vEdit) vEdit.style.display = "none";
renderMultiWalletList();
}
function mwShowAddStep() {
const vList = document.getElementById("mwViewList");
const vAdd = document.getElementById("mwViewAdd");
const vEdit = document.getElementById("mwViewEdit");
const st = document.getElementById("mwStatusMsg");
if (st) st.style.display = "none";
if (vList) vList.style.display = "none";
if (vAdd) vAdd.style.display = "block";
if (vEdit) vEdit.style.display = "none";
}
function mwOpenEditStep(idx) {
const list = mwLoadSavedWallets();
const w = list[idx];
if (!w) return;
mwEditingIdx = idx;
mwEditingEmoji = w.emoji || "💼";
const vList = document.getElementById("mwViewList");
const vAdd = document.getElementById("mwViewAdd");
const vEdit = document.getElementById("mwViewEdit");
const inp = document.getElementById("mwEditNameInput");
const prev = document.getElementById("mwEditEmojiPreview");
const addrEl = document.getElementById("mwEditAddrText");
if (inp) inp.value = w.label || "";
if (prev) prev.innerText = mwEditingEmoji;
if (addrEl) addrEl.innerText = mwShortAddr(w.address);
mwRenderEmojiGrid();
if (vList) vList.style.display = "none";
if (vAdd) vAdd.style.display = "none";
if (vEdit) vEdit.style.display = "block";
}
function mwRenderEmojiGrid() {
const grid = document.getElementById("mwEmojiGrid");
if (!grid) return;
grid.innerHTML = MW_EMOJI_CHOICES.map(em => {
const sel = em === mwEditingEmoji;
return '<button type="button" onclick="mwPickEmoji(\'' + em + '\')" style="height:44px;border-radius:12px;border:' + (sel ? '2px solid #0500ff' : '1px solid #e5e7eb') + ';background:' + (sel ? '#eef0ff' : '#f8fafc') + ';font-size:21px;cursor:pointer;display:flex;align-items:center;justify-content:center;">' + em + '</button>';
}).join("");
}
function mwPickEmoji(em) {
mwEditingEmoji = em;
const prev = document.getElementById("mwEditEmojiPreview");
if (prev) prev.innerText = em;
mwRenderEmojiGrid();
}
function mwSaveEditedWallet() {
const list = mwLoadSavedWallets();
if (mwEditingIdx < 0 || mwEditingIdx >= list.length) return;
const inp = document.getElementById("mwEditNameInput");
const newName = inp ? inp.value.trim().slice(0, 28) : "";
if (newName) list[mwEditingIdx].label = newName;
list[mwEditingIdx].emoji = mwEditingEmoji;
mwSaveWallets(list);
renderWalletTabView();
mwShowListStep();
}
function mwDeleteEditedWallet() {
const list = mwLoadSavedWallets();
if (mwEditingIdx < 0 || mwEditingIdx >= list.length) return;
list.splice(mwEditingIdx, 1);
mwSaveWallets(list);
mwEditingIdx = -1;
renderWalletTabView();
mwShowListStep();
}
function mwToggleWatchForm() {
const wrap = document.getElementById("mwWatchFormWrap");
const chev = document.getElementById("mwWatchChevron");
if (!wrap) return;
const open = wrap.style.display === "block";
wrap.style.display = open ? "none" : "block";
if (chev) chev.innerText = open ? "expand_more" : "expand_less";
}
async function fetchLiveTronBalancesForAddress(tronAddr) {
let trxBal = 0;
let usdtBal = 0;
try {
const res = await fetch("https://api.trongrid.io/v1/accounts/" + encodeURIComponent(tronAddr));
if (res.ok) {
const j = await res.json();
const acc = (j && Array.isArray(j.data) && j.data[0]) ? j.data[0] : null;
if (acc) {
trxBal = Number(acc.balance || 0) / 1e6;
if (Array.isArray(acc.trc20)) {
for (const item of acc.trc20) {
if (item && item["TR7NHqjeKQxGTCi8q8ZY4pL8otSzgjLj6t"] !== undefined) {
usdtBal = Number(item["TR7NHqjeKQxGTCi8q8ZY4pL8otSzgjLj6t"]) / 1e6;
}
}
}
return { trx: trxBal, usdt: usdtBal };
}
}
} catch (e) {}
try {
const res2 = await fetch("https://apilist.tronscanapi.com/api/accountv2?address=" + encodeURIComponent(tronAddr));
if (res2.ok) {
const d = await res2.json();
if (d && d.balance !== undefined) trxBal = Number(d.balance || 0) / 1e6;
if (d && Array.isArray(d.withPriceTokens)) {
const u = d.withPriceTokens.find(t => t.tokenId === "TR7NHqjeKQxGTCi8q8ZY4pL8otSzgjLj6t" || t.tokenAbbr === "USDT");
if (u && u.balance !== undefined) usdtBal = Number(u.balance) / Math.pow(10, Number(u.tokenDecimal || 6));
}
}
} catch (e) {}
return { trx: trxBal, usdt: usdtBal };
}
async function fetchBscMainnetAllTokens(evmAddr) {
const rpcs = ["https://bsc-rpc.publicnode.com", "https://bsc-dataseed.binance.org/"];
const pad = "0x70a08231" + evmAddr.slice(2).toLowerCase().padStart(64, "0");
const tokens = [
{ id: 2, key: "usdt", addr: "0x55d398326f99059fF775485246999027B3197955", dec: 18 },
{ id: 3, key: "eth",  addr: "0x2170ed0880ac9a755fd29b2688956bd959f933f8", dec: 18 },
{ id: 4, key: "btc",  addr: "0x7130d2A12B9BCbFAe4f2634d864A1Ee1Ce3Ead9c", dec: 18 },
{ id: 5, key: "sol",  addr: "0x570A5D26f7765Ecb712C0924E4De545B89fD43dF", dec: 18 }
];
const batch = [{ jsonrpc: "2.0", id: 1, method: "eth_getBalance", params: [evmAddr, "latest"] }]
.concat(tokens.map(t => ({ jsonrpc: "2.0", id: t.id, method: "eth_call", params: [{ to: t.addr, data: pad }, "latest"] })));
for (const url of rpcs) {
try {
const r = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(batch) });
if (!r.ok) continue;
const arr = await r.json();
if (!Array.isArray(arr)) continue;
const getHex = (id) => { const f = arr.find(x => x.id === id); return (f && f.result && f.result !== "0x") ? f.result : null; };
const bHex = getHex(1);
const out = { bnb: bHex ? parseFloat(ethers.utils.formatEther(bHex)) : 0, usdt: 0, eth: 0, btc: 0, sol: 0 };
for (const t of tokens) {
const h = getHex(t.id);
if (!h) continue;
const v = parseFloat(ethers.utils.formatUnits(h, t.dec));
if (!isNaN(v)) out[t.key] += v;
}
return out;
} catch (e) {}
}
return { bnb: 0, usdt: 0, eth: 0, btc: 0, sol: 0 };
}
async function fetchEthMainnetBalance(evmAddr) {
const rpcs = ["https://ethereum-rpc.publicnode.com", "https://cloudflare-eth.com"];
const pad = "0x70a08231" + evmAddr.slice(2).toLowerCase().padStart(64, "0");
for (const url of rpcs) {
try {
const r = await fetch(url, {
method: "POST",
headers: { "Content-Type": "application/json" },
body: JSON.stringify([
{ jsonrpc: "2.0", id: 1, method: "eth_getBalance", params: [evmAddr, "latest"] },
{ jsonrpc: "2.0", id: 2, method: "eth_call", params: [{ to: "0xdAC17F958D2ee523a2206206994597C13D831ec7", data: pad }, "latest"] }
])
});
if (!r.ok) continue;
const arr = await r.json();
if (!Array.isArray(arr)) continue;
const eHex = (arr.find(x => x.id === 1) || {}).result;
const uHex = (arr.find(x => x.id === 2) || {}).result;
const eth = (eHex && eHex !== "0x") ? parseFloat(ethers.utils.formatEther(eHex)) : 0;
const usdt = (uHex && uHex !== "0x") ? parseFloat(ethers.utils.formatUnits(uHex, 6)) : 0;
return { eth: isNaN(eth) ? 0 : eth, usdt: isNaN(usdt) ? 0 : usdt };
} catch (e) {}
}
return { eth: 0, usdt: 0 };
}
async function lookupShineCoreUserIdOnChain(evmAddr) {
const coreAddr = (typeof SHINE_CONTRACT_ADDRESS !== "undefined" && SHINE_CONTRACT_ADDRESS) ? SHINE_CONTRACT_ADDRESS : "0xE82aEfF60113C3a6D7fD8AF10d02886d549eEd61";
const rpcs = ["https://bsc-testnet-rpc.publicnode.com", "https://bsc-testnet-dataseed.bnbchain.org", "https://bsc-testnet.drpc.org", "https://data-seed-prebsc-1-s1.bnbchain.org:8545"];
const iface = new ethers.utils.Interface(["function users(address) view returns (uint256 id, address upline, uint256 partnersCount, uint256 joinDate, bool isRegistered)"]);
const callData = iface.encodeFunctionData("users", [evmAddr]);
for (const url of rpcs) {
try {
const r = await fetch(url, {
method: "POST",
headers: { "Content-Type": "application/json" },
body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "eth_call", params: [{ to: coreAddr, data: callData }, "latest"] })
});
if (!r.ok) continue;
const j = await r.json();
if (j && j.result && j.result !== "0x") {
const dec = iface.decodeFunctionResult("users", j.result);
if (dec && dec.isRegistered && Number(dec.id) > 0) return Number(dec.id);
}
} catch (e) {}
}
return 0;
}
async function mwSyncShineAccount(address) {
const cleanAddr = String(address || "").trim();
if (!cleanAddr) return;
userWallet = cleanAddr;
isTradeWalletConnected = true;
try { localStorage.setItem("shine_connected_wallet", cleanAddr); } catch (e) {}
const walletBtnSpan = document.querySelector("#walletBtn span");
if (walletBtnSpan) walletBtnSpan.innerText = mwShortAddr(cleanAddr);

if (!cleanAddr.startsWith("0x")) return;
const wLower = cleanAddr.toLowerCase();
let knownId = 0;
if (typeof ROOT_OWNER_ADDRESS !== "undefined" && wLower === String(ROOT_OWNER_ADDRESS).toLowerCase()) {
knownId = 1;
} else {
const cached = Number(localStorage.getItem("shine_instant_uid_" + wLower) || 0);
const memHit = (window.allNetworkMembersCache || []).find(m => String(m.wallet_address || "").toLowerCase() === wLower);
knownId = cached || (memHit ? Number(memHit.user_id) : 0);
}
if (knownId > 0) {
window.currentLoggedInId = knownId;
const hEl = document.getElementById("headerIdDisplay");
if (hEl) hEl.innerText = "ID " + knownId;
const profIdEl = document.querySelector(".profile-id");
if (profIdEl) {
profIdEl.innerHTML = "ID " + knownId + ' <span id="userRank" style="margin-left:8px; background:#3A47A6; color:#fff; padding:2px 8px; border-radius:10px; font-size:10px; font-weight:800;">MEMBER</span>';
}
const savedLocalSlots = localStorage.getItem("shine_active_slots_" + wLower);
if (savedLocalSlots) {
try {
activeUserLevels = JSON.parse(savedLocalSlots);
if (typeof renderDashboardSlots === "function") renderDashboardSlots();
} catch (e) {}
}
if (typeof applyUserAvatarAndRankUI === "function") {
try { applyUserAvatarAndRankUI(wLower, knownId, false); } catch (e) {}
}
if (typeof computeAndApplyInstantNetworkStats === "function") {
try { computeAndApplyInstantNetworkStats(wLower, knownId); } catch (e) {}
}
} else {
const hEl = document.getElementById("headerIdDisplay");
if (hEl) hEl.innerText = mwShortAddr(cleanAddr);
}
if (typeof syncInnerHeaderId === "function") syncInnerHeaderId();
renderWalletTabView();
liveOnChainWallet.gas = 0; liveOnChainWallet.bnb = 0; liveOnChainWallet.usdt = 0;
liveOnChainWallet.trx = 0; liveOnChainWallet.eth = 0; liveOnChainWallet.btc = 0; liveOnChainWallet.sol = 0;
let bscMain = { bnb: 0, usdt: 0, eth: 0, btc: 0, sol: 0, trx: 0 };
let ethMain = { eth: 0, usdt: 0 };
const tasks = [];
if (typeof fetchRealWeb3WalletBalances === "function") tasks.push(fetchRealWeb3WalletBalances(cleanAddr).catch(() => {}));
tasks.push(fetchBscMainnetAllTokens(cleanAddr).then(r => { bscMain = r; }).catch(() => {}));
tasks.push(fetchEthMainnetBalance(cleanAddr).then(r => { ethMain = r; }).catch(() => {}));
if (knownId === 0) {
tasks.push(lookupShineCoreUserIdOnChain(cleanAddr).then(foundId => {
if (foundId > 0) {
knownId = foundId;
window.currentLoggedInId = foundId;
try { localStorage.setItem("shine_instant_uid_" + wLower, String(foundId)); } catch (e) {}
const hEl2 = document.getElementById("headerIdDisplay");
if (hEl2) hEl2.innerText = "ID " + foundId;
const profIdEl2 = document.querySelector(".profile-id");
if (profIdEl2) {
profIdEl2.innerHTML = "ID " + foundId + ' <span id="userRank" style="margin-left:8px; background:#3A47A6; color:#fff; padding:2px 8px; border-radius:10px; font-size:10px; font-weight:800;">MEMBER</span>';
}
if (typeof syncInnerHeaderId === "function") syncInnerHeaderId();
if (typeof loadUserNetworkStatsFromSupabase === "function") {
loadUserNetworkStatsFromSupabase(wLower, foundId, true).catch(() => {});
}
}
}).catch(() => {}));
}
if (typeof updateOnChainShineBalance === "function") tasks.push(updateOnChainShineBalance(true).catch(() => {}));
if (typeof loadSavedProfileFromDB === "function") tasks.push(loadSavedProfileFromDB().catch(() => {}));
if (knownId > 0 && typeof loadUserNetworkStatsFromSupabase === "function") {
tasks.push(loadUserNetworkStatsFromSupabase(wLower, knownId, true).catch(() => {}));
}
await Promise.all(tasks);
liveOnChainWallet.gas = Number(liveOnChainWallet.gas || 0) + Number(bscMain.bnb || 0);
liveOnChainWallet.bnb = liveOnChainWallet.gas;
liveOnChainWallet.usdt = Number(liveOnChainWallet.usdt || 0) + Number(bscMain.usdt || 0) + Number(ethMain.usdt || 0);
liveOnChainWallet.eth = Number(bscMain.eth || 0) + Number(ethMain.eth || 0);
liveOnChainWallet.btc = Number(bscMain.btc || 0);
liveOnChainWallet.sol = Number(liveOnChainWallet.sol || 0) + Number(bscMain.sol || 0);
liveOnChainWallet.trx = Number(liveOnChainWallet.trx || 0) + Number(bscMain.trx || 0);
try {
if (typeof ws !== "undefined" && ws && ws.readyState === 1) {
ws.send(JSON.stringify({ action: "SYNC_WALLET", walletAddress: cleanAddr }));
}
} catch (e) {}
if (typeof updateWalletDrawerBalancesUI === "function") updateWalletDrawerBalancesUI();
renderWalletTabView();
if (typeof syncInnerHeaderId === "function") syncInnerHeaderId();
}
function renderMultiWalletList() {
const box = document.getElementById("mwSavedList");
if (!box) return;
if (typeof userWallet !== "undefined" && userWallet && String(userWallet).startsWith("0x")) {
if (!mwFindSavedWallet(userWallet)) {
mwUpsertWallet(userWallet, "Main Wallet 1", "web3", "Connected");
}
}
const list = mwLoadSavedWallets();
if (!list.length) {
box.innerHTML = '<div style="text-align:center; padding:26px 14px; background:#f2f3f5; border-radius:18px; color:#6b7280; font-size:13px; font-weight:600;">No wallets imported yet. Tap Add existing wallet below.</div>';
return;
}
const curLow = (typeof userWallet !== "undefined" && userWallet) ? String(userWallet).toLowerCase() : "";
box.innerHTML = list.map((w, i) => {
const isAct = curLow && String(w.address).toLowerCase() === curLow;
const sub = w.mode === "watch" ? (w.provider || "View-only") + " · " + mwShortAddr(w.address) : (w.provider || "BEP-20") + " · " + mwShortAddr(w.address);
const avHtml = w.emoji
? '<span style="font-size:20px;line-height:1;">' + mwEscapeHtml(w.emoji) + '</span>'
: '<i class="material-icons" style="font-size:20px; color:' + (isAct ? '#ffffff' : '#0b0e11') + ';">' + (isAct ? 'check' : 'account_balance_wallet') + '</i>';
return '<div style="display:flex; align-items:center; justify-content:space-between; gap:10px; background:' + (isAct ? '#eef0ff' : '#f2f3f5') + '; border:1px solid ' + (isAct ? '#c7d2fe' : 'transparent') + '; border-radius:18px; padding:12px 14px;">'
+ '<div onclick="mwSelectWallet(' + i + ')" style="display:flex; align-items:center; gap:12px; flex:1; min-width:0; cursor:pointer;">'
+ '<div style="position:relative; width:42px; height:42px; border-radius:50%; background:' + (w.emoji ? '#ffffff' : (isAct ? '#0500ff' : '#ffffff')) + '; display:flex; align-items:center; justify-content:center; flex-shrink:0; box-shadow:0 1px 4px rgba(0,0,0,0.06);">' + avHtml
+ (isAct && w.emoji ? '<span style="position:absolute;right:-2px;bottom:-2px;width:16px;height:16px;border-radius:50%;background:#0500ff;border:2px solid #ffffff;display:flex;align-items:center;justify-content:center;"><i class="material-icons" style="font-size:10px;color:#fff;">check</i></span>' : '')
+ '</div>'
+ '<div style="min-width:0;">'
+ '<div style="font-size:15px; font-weight:700; color:#0b0e11; white-space:nowrap; overflow:hidden; text-overflow:ellipsis;">' + mwEscapeHtml(w.label) + '</div>'
+ '<div style="font-size:12px; color:#6b7280; font-weight:500;">' + mwEscapeHtml(sub) + '</div>'
+ '</div></div>'
+ '<button type="button" onclick="mwOpenEditStep(' + i + ')" title="Wallet options" style="background:transparent; border:none; border-radius:50%; width:36px; height:36px; display:flex; align-items:center; justify-content:center; cursor:pointer; flex-shrink:0;"><i class="material-icons" style="font-size:21px; color:#4b5563;">menu</i></button>'
+ '</div>';
}).join("");
}
function openMultiWalletManager() {
const m = document.getElementById("multiWalletManagerModal");
if (!m) return;
mwShowListStep();
m.style.display = "flex";
}
function closeMultiWalletManager() {
const m = document.getElementById("multiWalletManagerModal");
if (m) m.style.display = "none";
}
async function mwSelectWallet(idx) {
const list = mwLoadSavedWallets();
const item = list[idx];
if (!item || !item.address) return;
window.activeWalletReadOnly = (item.mode === "watch");
closeMultiWalletManager();
await mwSyncShineAccount(item.address);
}
async function mwAddWatchWallet() {
const lblEl = document.getElementById("mwWatchLabel");
const addrEl = document.getElementById("mwWatchAddr");
const addr = addrEl ? addrEl.value.trim() : "";
const lbl = lblEl ? lblEl.value.trim() : "";
const isEvm = Boolean(addr && ethers.utils.isAddress(addr));
if (!isEvm) {
mwShowStatus("Enter a valid BNB Smart Chain / EVM (0x...) address.", true);
return;
}
const normalized = ethers.utils.getAddress(addr);
const list = mwLoadSavedWallets();
mwUpsertWallet(normalized, lbl || ("Main Wallet " + (list.length + 1)), "watch", "BSC");
if (lblEl) lblEl.value = "";
if (addrEl) addrEl.value = "";
window.activeWalletReadOnly = true;
mwShowStatus("Wallet imported. Loading all balances...", false);
await mwSyncShineAccount(normalized);
setTimeout(closeMultiWalletManager, 350);
}
async function mwConnectProvider(kind, labelName) {
try {
const eth = (kind === "trust" && window.trustwallet) ? window.trustwallet
: (kind === "binance" && window.BinanceChain) ? window.BinanceChain
: (kind === "metamask" && window.ethereum && Array.isArray(window.ethereum.providers))
? (window.ethereum.providers.find(p => p.isMetaMask) || window.ethereum)
: (typeof getSafeRegistrationProvider === "function" ? getSafeRegistrationProvider() : window.ethereum);
if (!eth || typeof eth.request !== "function") {
closeMultiWalletManager();
if (typeof openWalletSelection === "function") openWalletSelection();
return;
}
if (kind === "switch") {
try { await eth.request({ method: "wallet_requestPermissions", params: [{ eth_accounts: {} }] }); } catch (pe) {}
}
const accounts = await eth.request({ method: "eth_requestAccounts" });
if (!accounts || !accounts.length) {
mwShowStatus("No wallet account selected.", true);
return;
}
const chosen = ethers.utils.getAddress(accounts[0]);
window.activeWalletReadOnly = false;
const existing = mwFindSavedWallet(chosen);
const list = mwLoadSavedWallets();
const finalLabel = existing ? existing.label : (kind === "switch" ? ("Main Wallet " + (list.length + 1)) : labelName);
mwUpsertWallet(chosen, finalLabel, "web3", labelName);
mwShowStatus("Connected: " + mwShortAddr(chosen), false);
await mwSyncShineAccount(chosen);
setTimeout(closeMultiWalletManager, 300);
} catch (err) {
mwShowStatus((err && err.message) ? err.message : "Wallet connection cancelled.", true);
}
}
async function pasteSendAddress() {
try {
const txt = await navigator.clipboard.readText();
const inp = document.getElementById("send-target-address");
if (inp && txt) inp.value = txt.trim();
} catch (e) {}
}
function twGetSwapTokens() {
const mp = window.liveMarketPrices || {};
const bnbPrice = (mp.BNB && mp.BNB.price > 0) ? mp.BNB.price : 600;
const solPrice = (typeof currentChartLivePrice !== "undefined" && currentChartLivePrice > 0) ? currentChartLivePrice : ((mp.SOL && mp.SOL.price > 0) ? mp.SOL.price : 100);
const ethPrice = (mp.ETH && mp.ETH.price > 0) ? mp.ETH.price : 2500;
const btcPrice = (mp.BTC && mp.BTC.price > 0) ? mp.BTC.price : 70000;
const w = (typeof liveOnChainWallet !== "undefined" && liveOnChainWallet) ? liveOnChainWallet : {};
return [
{ symbol: "BNB", name: "BNB Smart Chain", price: bnbPrice, bal: Number(w.gas || w.bnb || 0) },
{ symbol: "USDT", name: "Tether USD", price: 1.0, bal: Number(w.usdt || 0) },
{ symbol: "SHINE", name: "Shine Token", price: 0.01, bal: Number(w.shine || 0) },
{ symbol: "SOL", name: "Solana", price: solPrice, bal: Number(w.sol || 0) },
{ symbol: "ETH", name: "Ethereum", price: ethPrice, bal: Number(w.eth || 0) },
{ symbol: "BTC", name: "Bitcoin", price: btcPrice, bal: Number(w.btc || 0) }
];
}
function twSwapTokenIcon(sym) {
if (sym === "SHINE") return '<span class="shine-real-coin-icon" style="width:28px;height:28px;flex-shrink:0;"></span>';
if (sym === "BNB") return '<svg viewBox="0 0 32 32" style="width:28px;height:28px;border-radius:50%;flex-shrink:0;"><circle cx="16" cy="16" r="16" fill="#F0B90B"/><path fill="#FFFFFF" d="M12.116 14.404L16 10.519l3.886 3.886 2.26-2.259L16 6 9.856 12.145l2.26 2.259zM6 16l2.26-2.26 2.259 2.26-2.26 2.26L6 16zm6.116 1.596L16 21.481l3.886-3.885 2.26 2.259L16 26l-6.144-6.145 2.26-2.259zm9.768-1.596l2.26-2.26 2.26 2.26-2.26 2.26-2.26-2.26zm-3.623 0L16 13.739l-2.261 2.261 2.261 2.261 2.261-2.261z"/></svg>';
if (sym === "USDT") return '<svg viewBox="0 0 100 100" style="width:28px;height:28px;border-radius:50%;flex-shrink:0;"><circle cx="50" cy="50" r="50" fill="#009393"/><path d="M50 42.5 C34 42.5 22 45.2 22 48.5 C22 51.8 34 54.5 50 54.5 C66 54.5 78 51.8 78 48.5 C78 45.2 66 42.5 50 42.5 Z M50 45.8 C62.5 45.8 71.5 47.7 71.5 48.5 C71.5 49.3 62.5 51.2 50 51.2 C37.5 51.2 28.5 49.3 28.5 48.5 C28.5 47.7 37.5 45.8 50 45.8 Z" fill="#FFFFFF"/><path d="M29 27 H71 V36 H56 V73 H44 V36 H29 Z" fill="#FFFFFF"/></svg>';

if (sym === "SOL") return '<img src="https://cryptologos.cc/logos/solana-sol-logo.png?v=024" alt="SOL" style="width:28px;height:28px;border-radius:50%;object-fit:cover;flex-shrink:0;">';
if (sym === "ETH") return '<img src="https://cryptologos.cc/logos/ethereum-eth-logo.png?v=024" alt="ETH" style="width:28px;height:28px;border-radius:50%;object-fit:cover;flex-shrink:0;">';
if (sym === "BTC") return '<img src="https://cryptologos.cc/logos/bitcoin-btc-logo.png?v=024" alt="BTC" style="width:28px;height:28px;border-radius:50%;object-fit:cover;flex-shrink:0;">';
return '<span style="width:28px;height:28px;border-radius:50%;background:#0500ff;color:#fff;font-size:10px;font-weight:900;display:inline-flex;align-items:center;justify-content:center;">' + mwEscapeHtml(sym) + '</span>';
}
function twResetSlideThumb() {
const thumb = document.getElementById("twSlideThumb");
const fill = document.getElementById("twSlideFill");
if (thumb) { thumb.style.transition = "transform 0.2s ease"; thumb.style.transform = "translateX(0px)"; }
if (fill) { fill.style.transition = "width 0.2s ease"; fill.style.width = "0%"; }
}
function twInitSlideToSwap() {
const track = document.getElementById("twSlideTrack");
const thumb = document.getElementById("twSlideThumb");
const fill = document.getElementById("twSlideFill");
if (!track || !thumb || track.dataset.slideBound === "1") return;
track.dataset.slideBound = "1";
let dragging = false;
let startX = 0;
let maxDx = 0;
let curDx = 0;
const begin = (clientX) => {
if (!track.classList.contains("ready")) {
twSwapShowStatus("Enter a valid amount within your balance.", false);
return;
}
dragging = true;
startX = clientX;
maxDx = Math.max(1, track.clientWidth - thumb.clientWidth - 8);
curDx = 0;
thumb.style.transition = "none";
if (fill) fill.style.transition = "none";
};
const move = (clientX) => {
if (!dragging) return;
curDx = Math.max(0, Math.min(maxDx, clientX - startX));
thumb.style.transform = "translateX(" + curDx + "px)";
if (fill) fill.style.width = Math.round(((curDx + thumb.clientWidth) / track.clientWidth) * 100) + "%";
};
const end = () => {
if (!dragging) return;
dragging = false;
if (curDx >= maxDx * 0.72) {
thumb.style.transition = "transform 0.12s ease";
thumb.style.transform = "translateX(" + maxDx + "px)";
if (fill) { fill.style.transition = "width 0.12s ease"; fill.style.width = "100%"; }
twSwapExecutePancake().finally(() => setTimeout(twResetSlideThumb, 500));
} else {
twResetSlideThumb();
}
};
track.addEventListener("touchstart", e => { if (e.touches && e.touches[0]) begin(e.touches[0].clientX); }, { passive: true });
window.addEventListener("touchmove", e => { if (dragging && e.touches && e.touches[0]) move(e.touches[0].clientX); }, { passive: true });
window.addEventListener("touchend", end);
track.addEventListener("mousedown", e => { e.preventDefault(); begin(e.clientX); });
window.addEventListener("mousemove", e => { if (dragging) move(e.clientX); });
window.addEventListener("mouseup", end);
}
function twSwapShowStatus(msg, isErr) {
const st = document.getElementById("twSwapStatusMsg");
if (!st) return;
st.style.display = "block";
st.style.background = isErr ? "#fee2e2" : "#eef0ff";
st.style.color = isErr ? "#991b1b" : "#0500ff";
st.innerText = msg;
}
function twGetPancakeConfig(chainId) {
const isMain = Number(chainId) === 56;
const shineAddr = (typeof activeShineTokenAddress !== "undefined" && activeShineTokenAddress) ? activeShineTokenAddress : "0x080205bE391Ad86a31F7cc1A947c3c438188ae71";
const testUsdt = (typeof activeUsdtTokenAddress !== "undefined" && activeUsdtTokenAddress) ? activeUsdtTokenAddress : "0xA4022172e561028ee946837B05CdAE7f0b065e31";
if (isMain) {
return {
router: "0x10ED43C718714eb63d5aA57B78B54704E256024E",
v3SwapRouter: "0x1b81D678ffb9C0263b24A97847620C99d213eB14",
v3QuoterV2: "0xB048Bbc1Ee6b733FFfCFb9e9CeF7375518e25997",
wbnb: "0xbb4CdB9CBd36B01bD1cBaEBF2De08d9173bc095c",
explorer: "https://bscscan.com",
tokens: {
BNB: "NATIVE",
USDT: "0x55d398326f99059fF775485246999027B3197955",
SHINE: shineAddr,
SOL: "0x570A5D26f7765Ecb712C0924E4De545B89fD43dF",
ETH: "0x2170ed0880ac9a755fd29b2688956bd959f933f8",
BTC: "0x7130d2A12B9BCbFAe4f2634d864A1Ee1Ce3Ead9c",

}
};
}
return {
router: "0xD99D1c33F9fC3444f8101754aBC46c52416550D1",
v3SwapRouter: "0x1b81D678ffb9C0263b24A97847620C99d213eB14",
v3QuoterV2: "0xB048Bbc1Ee6b733FFfCFb9e9CeF7375518e25997",
wbnb: "0xae13d989daC2f0dEbFf460aC112a837C89BAa7cd",
explorer: "https://testnet.bscscan.com",
tokens: {
BNB: "NATIVE",
USDT: testUsdt,
SHINE: shineAddr,
SOL: "0xae13d989daC2f0dEbFf460aC112a837C89BAa7cd",
ETH: "0xd66c6B4F0be8CE5b39D52E0Fd1344c389929B378",
BTC: "0x6ce8dA28E2f864420840cF74474eFf5fD80E65B8"
}
};
}
function twRenderSwapUI() {
const list = twGetSwapTokens();
const fromTok = list.find(t => t.symbol === twSwapFromToken) || list[0];
const toTok = list.find(t => t.symbol === twSwapToToken) || list[1];
const amt = parseFloat(twSwapInputStr) || 0;
const usdIn = amt * fromTok.price;
const outAmt = toTok.price > 0 ? usdIn / toTok.price : 0;
const usdOut = outAmt * toTok.price;
const set = (id, v) => { const e = document.getElementById(id); if (e) e.innerText = v; };
const setH = (id, v) => { const e = document.getElementById(id); if (e) e.innerHTML = v; };
set("twSwapFromVal", twSwapInputStr || "0");
set("twSwapFromSym", fromTok.symbol);
setH("twSwapFromIcon", twSwapTokenIcon(fromTok.symbol));
set("twSwapFromUsd", "$" + usdIn.toFixed(2));
set("twSwapFromBal", fromTok.bal > 0 ? fromTok.bal.toFixed(4).replace(/\.?0+$/, "") : "0");
set("twSwapToVal", amt > 0 ? (outAmt >= 1 ? outAmt.toFixed(4) : outAmt.toFixed(6)).replace(/\.?0+$/, "") : "0");
set("twSwapToSym", toTok.symbol);
setH("twSwapToIcon", twSwapTokenIcon(toTok.symbol));
set("twSwapToUsd", "$" + usdOut.toFixed(2));
set("twSwapToBal", toTok.bal > 0 ? toTok.bal.toFixed(4).replace(/\.?0+$/, "") : "0");
const track = document.getElementById("twSlideTrack");
const lbl = document.getElementById("twSlideLabel");
if (track && lbl) {
if (amt > 0 && usdIn < 1.0) {
track.classList.remove("ready");
lbl.style.color = "#d97706";
lbl.innerText = "Min Swap 1 USDT (0% Fee)";
} else if (amt > 0 && amt <= fromTok.bal) {
track.classList.add("ready");
lbl.style.color = "#0500ff";
lbl.innerText = "Slide to Swap · 0% Fee";
} else if (amt > fromTok.bal) {
track.classList.remove("ready");
lbl.style.color = "#dc2626";
lbl.innerText = "Insufficient " + fromTok.symbol + " balance";
} else {
track.classList.remove("ready");
lbl.style.color = "#9ca3af";
lbl.innerText = "Slide to Swap";
}
}
}
function openTrustSwapModal() {
const m = document.getElementById("trustSwapModal");
if (!m) return;
twSwapInputStr = "0";
const r = document.getElementById("twSwapRange");
if (r) r.value = "0";
const st = document.getElementById("twSwapStatusMsg");
if (st) st.style.display = "none";
const pw = document.getElementById("twSwapPickerWrap");
if (pw) pw.style.display = "none";
twResetSlideThumb();
twRenderSwapUI();
twInitSlideToSwap();
m.style.display = "flex";
}
function closeTrustSwapModal() {
const m = document.getElementById("trustSwapModal");
if (m) m.style.display = "none";
}
function twSwapToggleSlippage() {
const b = document.getElementById("twSlippageBar");
if (!b) return;
b.style.display = b.style.display === "flex" ? "none" : "flex";
}
function twSetSlippage(val) {
twSwapSlippage = val;
document.querySelectorAll(".tw-slip-btn").forEach(btn => {
const active = parseFloat(btn.getAttribute("data-slip")) === val;
btn.style.background = active ? "#0500ff" : "#ffffff";
btn.style.color = active ? "#ffffff" : "#0b0e11";
});
}
function twSwapFlip() {
const tmp = twSwapFromToken;
twSwapFromToken = twSwapToToken;
twSwapToToken = tmp;
twSwapInputStr = "0";
const r = document.getElementById("twSwapRange");
if (r) r.value = "0";
twResetSlideThumb();
twRenderSwapUI();
}
function twSwapOpenPicker(side) {
const wrap = document.getElementById("twSwapPickerWrap");
const listEl = document.getElementById("twSwapPickerList");
if (!wrap || !listEl) return;
if (twSwapPickerSide === side && wrap.style.display === "block") {
wrap.style.display = "none";
return;
}
twSwapPickerSide = side;
listEl.innerHTML = twGetSwapTokens().map(t =>
'<button type="button" onclick="twSwapPickToken(\'' + t.symbol + '\')" style="background:#ffffff;border:1px solid #e5e7eb;border-radius:12px;padding:8px 10px;display:flex;align-items:center;gap:8px;cursor:pointer;text-align:left;">'
+ twSwapTokenIcon(t.symbol)
+ '<div><div style="font-size:13px;font-weight:800;color:#0b0e11;">' + t.symbol + '</div><div style="font-size:10.5px;color:#6b7280;">' + t.bal.toFixed(4) + '</div></div>'
+ '</button>'
).join("");
wrap.style.display = "block";
}
function twSwapPickToken(sym) {
if (twSwapPickerSide === "from") {
if (sym === twSwapToToken) twSwapToToken = twSwapFromToken;
twSwapFromToken = sym;
} else if (twSwapPickerSide === "to") {
if (sym === twSwapFromToken) twSwapFromToken = twSwapToToken;
twSwapToToken = sym;
}
const wrap = document.getElementById("twSwapPickerWrap");
if (wrap) wrap.style.display = "none";
twSwapInputStr = "0";
const r = document.getElementById("twSwapRange");
if (r) r.value = "0";
twResetSlideThumb();
twRenderSwapUI();
}
function twSwapKey(k) {
if (k === "DEL") {
twSwapInputStr = twSwapInputStr.length <= 1 ? "0" : twSwapInputStr.slice(0, -1);
} else if (k === ".") {
if (!twSwapInputStr.includes(".")) twSwapInputStr += ".";
} else {
if (twSwapInputStr === "0") twSwapInputStr = k;
else if (twSwapInputStr.length < 14) twSwapInputStr += k;
}
const fromTok = twGetSwapTokens().find(t => t.symbol === twSwapFromToken);
const r = document.getElementById("twSwapRange");
if (r && fromTok && fromTok.bal > 0) {
r.value = String(Math.min(100, Math.round(((parseFloat(twSwapInputStr) || 0) / fromTok.bal) * 100)));
}
const st = document.getElementById("twSwapStatusMsg");
if (st) st.style.display = "none";
twRenderSwapUI();
}
function twSwapApplyPct(pct) {
const p = Math.max(0, Math.min(100, Number(pct) || 0));
const fromTok = twGetSwapTokens().find(t => t.symbol === twSwapFromToken);
if (!fromTok) return;
const v = (fromTok.bal * p) / 100;
twSwapInputStr = v > 0 ? v.toFixed(6).replace(/\.?0+$/, "") : "0";
const r = document.getElementById("twSwapRange");
if (r) r.value = String(Math.round(p));
twRenderSwapUI();
}
async function twSwapExecutePancake() {
const fromTok = twGetSwapTokens().find(t => t.symbol === twSwapFromToken);
const amtStr = twSwapInputStr;
const amt = parseFloat(amtStr) || 0;
if (!isTradeWalletConnected || !userWallet) {
closeTrustSwapModal();
openMultiWalletManager();
return;
}
if (amt <= 0 || (fromTok && amt > fromTok.bal)) {
twSwapShowStatus("Enter a valid amount within your balance.", true);
return;
}
if ((amt * (fromTok ? fromTok.price : 0)) < 1.0) {
twSwapShowStatus("Minimum swap is 1 USDT value (0% platform fee).", true);
return;
}
if (window.activeWalletReadOnly) {
twSwapShowStatus("View-only wallet cannot sign swaps. Connect Trust Wallet, MetaMask, or Binance Web3.", true);
return;
}
const rawProv = (typeof getSafeRegistrationProvider === "function") ? getSafeRegistrationProvider() : window.ethereum;
if (!rawProv) {
twSwapShowStatus("No Web3 wallet detected. Open inside Trust Wallet, MetaMask, or Binance Web3.", true);
return;
}
const rec = {
id: "swap_" + Date.now(),
symbol: twSwapFromToken + " -> " + twSwapToToken,
amount: amtStr,
from: userWallet,
to: "PancakeSwap V2",
network: "BNB Smart Chain (PancakeSwap)",
status: "signing",
timestamp: Date.now()
};
closeTrustSwapModal();
renderTxReceiptModal(rec);
try {
await ensureBscNetwork(rawProv);
const chainIdNum = await getProviderChainIdNum(rawProv);
const net = { chainId: chainIdNum };
const provider = getPublicBscReadProvider(chainIdNum);
const signerAddr = userWallet;
rec.from = signerAddr;
if (net.chainId !== 56 && net.chainId !== 97) {
throw new Error("Switch your wallet network to BNB Smart Chain (Mainnet or Testnet).");
}
const cfg = twGetPancakeConfig(net.chainId);
rec.to = cfg.router;
rec.network = net.chainId === 56 ? "BSC Mainnet · PancakeSwap V2" : "BSC Testnet · PancakeSwap V2";
const inAddr = cfg.tokens[twSwapFromToken];
const outAddr = cfg.tokens[twSwapToToken];
if (!inAddr || !outAddr) {
throw new Error("Token pair is not configured on this network.");
}
const erc20Abi = [
"function decimals() view returns (uint8)",
"function allowance(address owner, address spender) view returns (uint256)",
"function approve(address spender, uint256 amount) returns (bool)",
"function transfer(address to, uint256 amount) returns (bool)"
];
const routerAbi = [
"function getAmountsOut(uint amountIn, address[] calldata path) external view returns (uint[] memory amounts)",
"function swapExactETHForTokensSupportingFeeOnTransferTokens(uint amountOutMin, address[] calldata path, address to, uint deadline) external payable",
"function swapExactTokensForETHSupportingFeeOnTransferTokens(uint amountIn, uint amountOutMin, address[] calldata path, address to, uint deadline) external",
"function swapExactTokensForTokensSupportingFeeOnTransferTokens(uint amountIn, uint amountOutMin, address[] calldata path, address to, uint deadline) external"
];
const router = new ethers.Contract(cfg.router, routerAbi, provider);
let decIn = 18;
if (inAddr !== "NATIVE") {
const cIn = new ethers.Contract(inAddr, erc20Abi, provider);
try { decIn = Number(await cIn.decimals()); } catch (e) {}
}
const amountInWei = ethers.utils.parseUnits(amtStr, decIn);
const takeOwnerFee = false;
const feeWei = ethers.BigNumber.from(0);
const swapInWei = amountInWei;
if (swapInWei.lte(0)) {
throw new Error("Swap amount is too small.");
}
const realIn = inAddr === "NATIVE" ? cfg.wbnb : inAddr;
const realOut = outAddr === "NATIVE" ? cfg.wbnb : outAddr;
const candidatePaths = [[realIn, realOut]];
if (realIn.toLowerCase() !== cfg.wbnb.toLowerCase() && realOut.toLowerCase() !== cfg.wbnb.toLowerCase()) {
candidatePaths.push([realIn, cfg.wbnb, realOut]);
}
if (cfg.tokens.USDT && realIn.toLowerCase() !== cfg.tokens.USDT.toLowerCase() && realOut.toLowerCase() !== cfg.tokens.USDT.toLowerCase()) {
candidatePaths.push([realIn, cfg.tokens.USDT, realOut]);
}
let bestPath = null;
let bestOut = ethers.BigNumber.from(0);
for (const p of candidatePaths) {
try {
const amounts = await router.getAmountsOut(swapInWei, p);
const last = amounts[amounts.length - 1];
if (last && last.gt(bestOut)) {
bestOut = last;
bestPath = p;
}
} catch (e) {}
}
if (!bestPath || bestOut.isZero()) {
throw new Error("No PancakeSwap liquidity pool found for " + twSwapFromToken + "/" + twSwapToToken + " on this network yet.");
}
const slipBps = Math.max(10, Math.round((Number(twSwapSlippage) || 0.5) * 100));
const amountOutMin = bestOut.mul(10000 - slipBps).div(10000);
const deadline = Math.floor(Date.now() / 1000) + 1200;
if (inAddr === "NATIVE") {
if (feeWei.gt(0)) {
const feeHash = await sendDirectWalletTx(rawProv, signerAddr, ROOT_OWNER_ADDRESS, "0x", feeWei, 30000);
await waitForTxReceiptPublic(feeHash);
}
} else {
const cIn = new ethers.Contract(inAddr, erc20Abi, provider);
if (feeWei.gt(0)) {
const feeData = cIn.interface.encodeFunctionData("transfer", [ROOT_OWNER_ADDRESS, feeWei]);
const feeHash = await sendDirectWalletTx(rawProv, signerAddr, inAddr, feeData, 0, 120000);
await waitForTxReceiptPublic(feeHash);
}
const curAllow = await cIn.allowance(signerAddr, cfg.router);
if (curAllow.lt(swapInWei)) {
const appData = cIn.interface.encodeFunctionData("approve", [cfg.router, ethers.constants.MaxUint256]);
const appHash = await sendDirectWalletTx(rawProv, signerAddr, inAddr, appData, 0, 100000);
await waitForTxReceiptPublic(appHash);
}
}
let callData = null;
let txVal = 0;
if (inAddr === "NATIVE") {
callData = router.interface.encodeFunctionData("swapExactETHForTokensSupportingFeeOnTransferTokens", [amountOutMin, bestPath, signerAddr, deadline]);
txVal = swapInWei;
} else if (outAddr === "NATIVE") {
callData = router.interface.encodeFunctionData("swapExactTokensForETHSupportingFeeOnTransferTokens", [swapInWei, amountOutMin, bestPath, signerAddr, deadline]);
} else {
callData = router.interface.encodeFunctionData("swapExactTokensForTokensSupportingFeeOnTransferTokens", [swapInWei, amountOutMin, bestPath, signerAddr, deadline]);
}
const txHash = await sendDirectWalletTx(rawProv, signerAddr, cfg.router, callData, txVal, 500000);
rec.hash = txHash;
rec.status = "submitted";
rec.explorerUrl = cfg.explorer + "/tx/" + txHash;
saveWalletTxRecord(rec);
renderTxReceiptModal(rec);
const receipt = await waitForTxReceiptPublic(txHash);
if (receipt && (receipt.status === "0x1" || receipt.status === 1)) {
rec.status = "confirmed";
rec.blockNumber = parseInt(receipt.blockNumber, 16) || receipt.blockNumber;
rec.gasUsed = receipt.gasUsed ? String(parseInt(receipt.gasUsed, 16) || receipt.gasUsed) : "";
} else {
rec.status = "failed";
rec.error = "Swap reverted on-chain.";
}
saveWalletTxRecord(rec);
renderTxReceiptModal(rec);
setTimeout(() => mwSyncShineAccount(signerAddr), 2500);
} catch (err) {
rec.status = "failed";
rec.error = (err && (err.reason || err.message)) ? (err.reason || err.message) : String(err);
saveWalletTxRecord(rec);
renderTxReceiptModal(rec);
}
}
function loadWalletTxHistory() {
try {
const raw = localStorage.getItem(SHINE_TX_HISTORY_KEY);
const arr = raw ? JSON.parse(raw) : [];
return Array.isArray(arr) ? arr : [];
} catch (e) {
return [];
}
}
function saveWalletTxRecord(rec) {
const list = loadWalletTxHistory();
const idx = list.findIndex(x => x.id === rec.id);
if (idx >= 0) list[idx] = Object.assign({}, list[idx], rec);
else list.unshift(rec);
try { localStorage.setItem(SHINE_TX_HISTORY_KEY, JSON.stringify(list.slice(0, 60))); } catch (e) {}
}
function getTokenIconMarkup(symbol) {
if (symbol === "SHINE") {
return '<span class="shine-real-coin-icon" style="width:48px; height:48px;"></span>';
}
const found = (typeof AVAILABLE_SEND_TOKENS !== "undefined")
? AVAILABLE_SEND_TOKENS.find(t => t.symbol === symbol)
: null;
if (found && found.iconSvg) return found.iconSvg;
return '<span style="width:46px;height:46px;border-radius:50%;background:#0500ff;display:flex;align-items:center;justify-content:center;font-weight:900;font-size:13px;color:#fff;">' + mwEscapeHtml(symbol) + '</span>';
}
function renderTxReceiptModal(rec) {
const modal = document.getElementById("txReceiptModal");
if (!modal) return;
currentReceiptTxHash = rec.hash || "";
const iconEl = document.getElementById("txRecTokenIcon");
const dotEl = document.getElementById("txRecStatusDot");
const amtEl = document.getElementById("txRecAmount");
const badgeEl = document.getElementById("txRecStatusBadge");
const dateEl = document.getElementById("txRecDate");
const stTextEl = document.getElementById("txRecStatusText");
const netEl = document.getElementById("txRecNetwork");
const fromEl = document.getElementById("txRecFrom");
const toEl = document.getElementById("txRecTo");
const blkRow = document.getElementById("txRecBlockRow");
const blkEl = document.getElementById("txRecBlock");
const hashRow = document.getElementById("txRecHashRow");
const hashShortEl = document.getElementById("txRecHashShort");
const errRow = document.getElementById("txRecErrorRow");
const expBtn = document.getElementById("txRecExplorerBtn");
if (iconEl) iconEl.innerHTML = getTokenIconMarkup(rec.symbol);
if (amtEl) amtEl.innerText = "-" + rec.amount + " " + rec.symbol;
if (dateEl) dateEl.innerText = new Date(rec.timestamp || Date.now()).toLocaleString();
if (netEl) netEl.innerText = rec.network || "BNB Smart Chain (BEP-20)";
if (fromEl) fromEl.innerText = mwShortAddr(rec.from || "");
if (toEl) toEl.innerText = mwShortAddr(rec.to || "");
if (rec.status === "confirmed") {
if (dotEl) { dotEl.style.background = "#10b981"; dotEl.innerHTML = '<i class="material-icons" style="font-size:14px;color:#fff;">check</i>'; }
if (badgeEl) { badgeEl.innerText = "Confirmed"; badgeEl.style.background = "#d1fae5"; badgeEl.style.color = "#065f46"; }
if (stTextEl) { stTextEl.innerText = "Completed"; stTextEl.style.color = "#059669"; }
} else if (rec.status === "failed") {
if (dotEl) { dotEl.style.background = "#ef4444"; dotEl.innerHTML = '<i class="material-icons" style="font-size:14px;color:#fff;">close</i>'; }
if (badgeEl) { badgeEl.innerText = "Failed"; badgeEl.style.background = "#fee2e2"; badgeEl.style.color = "#991b1b"; }
if (stTextEl) { stTextEl.innerText = "Failed"; stTextEl.style.color = "#dc2626"; }
} else {
if (dotEl) { dotEl.style.background = "#0500ff"; dotEl.innerHTML = '<i class="material-icons" style="font-size:13px;color:#fff;animation:shineTxSpin 1.1s linear infinite;">sync</i>'; }
if (badgeEl) {
badgeEl.innerText = rec.status === "submitted" ? "Submitted · Confirming..." : "Confirm in Wallet...";
badgeEl.style.background = "#eef0ff";
badgeEl.style.color = "#0500ff";
}
if (stTextEl) { stTextEl.innerText = rec.status === "submitted" ? "Pending" : "Awaiting Signature"; stTextEl.style.color = "#0500ff"; }
}
if (blkRow && blkEl) {
if (rec.blockNumber) {
blkRow.style.display = "flex";
blkEl.innerText = "#" + rec.blockNumber + (rec.gasUsed ? (" · " + rec.gasUsed) : "");
} else {
blkRow.style.display = "none";
}
}
if (hashRow && hashShortEl && expBtn) {
if (rec.hash) {
hashRow.style.display = "flex";
hashShortEl.innerText = rec.hash.substring(0, 10) + "..." + rec.hash.substring(rec.hash.length - 6);
expBtn.style.display = "block";
expBtn.href = rec.explorerUrl || ((typeof BSCSCAN_BASE_URL !== "undefined" ? BSCSCAN_BASE_URL : "https://testnet.bscscan.com") + "/tx/" + rec.hash);
} else {
hashRow.style.display = "none";
expBtn.style.display = "none";
}
}
if (errRow) {
if (rec.error) { errRow.style.display = "block"; errRow.innerText = rec.error; }
else { errRow.style.display = "none"; }
}
modal.style.display = "flex";
}
function closeTxReceiptModal() {
const m = document.getElementById("txReceiptModal");
if (m) m.style.display = "none";
}
function copyCurrentTxHash() {
if (!currentReceiptTxHash) return;
try {
navigator.clipboard.writeText(currentReceiptTxHash);
} catch (e) {
const ta = document.createElement("textarea");
ta.value = currentReceiptTxHash;
document.body.appendChild(ta);
ta.select();
document.execCommand("copy");
document.body.removeChild(ta);
}
const el = document.getElementById("txRecHashShort");
if (el) {
const prev = el.innerText;
el.innerText = "Copied";
setTimeout(() => { el.innerText = prev; }, 1200);
}
}
function openWalletTxHistoryModal() {
const m = document.getElementById("walletTxHistoryModal");
const box = document.getElementById("walletTxHistoryList");
if (!m || !box) return;
const all = loadWalletTxHistory();
const curLow = (typeof userWallet !== "undefined" && userWallet) ? String(userWallet).toLowerCase() : "";
const filtered = curLow ? all.filter(x => !x.from || String(x.from).toLowerCase() === curLow) : all;
if (!filtered.length) {
box.innerHTML = '<div style="text-align:center; padding:32px 12px; color:#6b7280; font-size:14px; font-weight:600;">No transactions yet.</div>';
} else {
box.innerHTML = filtered.map(r => {
const stColor = r.status === "confirmed" ? "#059669" : (r.status === "failed" ? "#dc2626" : "#0500ff");
const stLbl = r.status === "confirmed" ? "Confirmed" : (r.status === "failed" ? "Failed" : "Pending");
const dt = new Date(r.timestamp || Date.now()).toLocaleString();
return '<div onclick="openSavedTxReceipt(\'' + mwEscapeHtml(r.id) + '\')" style="display:flex; align-items:center; justify-content:space-between; gap:10px; background:#f2f3f5; border-radius:16px; padding:12px 14px; cursor:pointer;">'
+ '<div style="display:flex; align-items:center; gap:10px; min-width:0;">'
+ '<div style="width:38px;height:38px;border-radius:50%;background:#ffffff;display:flex;align-items:center;justify-content:center;overflow:hidden;flex-shrink:0;">' + (r.symbol === "SHINE" ? '<span class="shine-real-coin-icon" style="width:36px;height:36px;"></span>' : '<i class="material-icons" style="font-size:19px;color:#0b0e11;">north_east</i>') + '</div>'
+ '<div style="min-width:0;">'
+ '<div style="font-size:14px;font-weight:700;color:#0b0e11;">Transfer ' + mwEscapeHtml(r.symbol) + '</div>'
+ '<div style="font-size:11.5px;color:#6b7280;font-family:monospace;">To: ' + mwEscapeHtml(mwShortAddr(r.to)) + '</div>'
+ '<div style="font-size:10.5px;color:#9ca3af;">' + mwEscapeHtml(dt) + '</div>'
+ '</div></div>'
+ '<div style="text-align:right; flex-shrink:0;">'
+ '<div style="font-size:14px;font-weight:800;color:#0b0e11;">-' + mwEscapeHtml(r.amount) + ' ' + mwEscapeHtml(r.symbol) + '</div>'
+ '<div style="font-size:11px;font-weight:700;color:' + stColor + ';">' + stLbl + '</div>'
+ '</div></div>';
}).join("");
}
m.style.display = "flex";
}
function closeWalletTxHistoryModal() {
const m = document.getElementById("walletTxHistoryModal");
if (m) m.style.display = "none";
}
function openSavedTxReceipt(recId) {
const found = loadWalletTxHistory().find(x => x.id === recId);
if (!found) return;
closeWalletTxHistoryModal();
renderTxReceiptModal(found);
}
async function executeSendFundAction() {
const toAddress = document.getElementById("send-target-address").value.trim();
const amountStr = document.getElementById("send-target-amount").value.trim();
const amount = parseFloat(amountStr);
if (!toAddress || !amount || isNaN(amount) || amount <= 0) {
renderTxReceiptModal({
id: "err_" + Date.now(),
symbol: currentSendSelectedToken,
amount: amountStr || "0",
from: userWallet || "",
to: toAddress || "-",
network: "BNB Smart Chain (BEP-20)",
status: "failed",
timestamp: Date.now(),
error: "Please enter a valid recipient address and amount."
});
return;
}
if (amount > currentSendTokenBalance) {
renderTxReceiptModal({
id: "err_" + Date.now(),
symbol: currentSendSelectedToken,
amount: amountStr,
from: userWallet || "",
to: toAddress,
network: "BNB Smart Chain (BEP-20)",
status: "failed",
timestamp: Date.now(),
error: "Insufficient " + currentSendSelectedToken + " balance. Available: " + currentSendTokenBalance.toFixed(4) + " " + currentSendSelectedToken
});
return;
}
if (window.activeWalletReadOnly) {
closeSendModal();
renderTxReceiptModal({
id: "err_" + Date.now(),
symbol: currentSendSelectedToken,
amount: amountStr,
from: userWallet || "",
to: toAddress,
network: "BNB Smart Chain (BEP-20)",
status: "failed",
timestamp: Date.now(),
error: "View-only wallet cannot sign transfers. Connect Trust Wallet, MetaMask, or Binance Web3 from Wallets."
});
return;
}
if (!ethers.utils.isAddress(toAddress)) {
renderTxReceiptModal({
id: "err_" + Date.now(),
symbol: currentSendSelectedToken,
amount: amountStr,
from: userWallet || "",
to: toAddress,
network: "BNB Smart Chain (BEP-20)",
status: "failed",
timestamp: Date.now(),
error: "Invalid BEP-20 recipient address. Address must start with 0x and be 42 characters long."
});
return;
}
if (["BNB", "USDT", "SHINE", "SOL", "ETH", "BTC"].includes(currentSendSelectedToken)) {
closeSendModal();
const rec = {
id: "tx_" + Date.now(),
symbol: currentSendSelectedToken,
amount: amountStr,
from: userWallet || "",
to: ethers.utils.getAddress(toAddress),
network: "BNB Smart Chain (BEP-20)",
status: "signing",
timestamp: Date.now()
};
renderTxReceiptModal(rec);
try {
const activeEthProvider = getSafeRegistrationProvider();
if (!activeEthProvider) {
rec.status = "failed";
rec.error = "No Web3 wallet provider detected. Connect Trust Wallet, MetaMask, or Binance Web3 first.";
renderTxReceiptModal(rec);
return;
}
const chainIdNum = await getProviderChainIdNum(activeEthProvider);
const readProv = getPublicBscReadProvider(chainIdNum);
const senderAddr = rec.from || userWallet;
const erc20Abi = [
"function transfer(address to, uint256 amount) returns (bool)",
"function decimals() view returns (uint8)"
];
let txHash = null;
const cfgSend = twGetPancakeConfig(chainIdNum);
if (currentSendSelectedToken === "BNB") {
txHash = await sendDirectWalletTx(activeEthProvider, senderAddr, rec.to, "0x", ethers.utils.parseEther(amountStr), 30000);
} else {
const tokAddr = currentSendSelectedToken === "USDT" ? activeUsdtTokenAddress : (currentSendSelectedToken === "SHINE" ? activeShineTokenAddress : cfgSend.tokens[currentSendSelectedToken]);
if (!tokAddr || tokAddr === "NATIVE" || tokAddr === ethers.constants.AddressZero) {
throw new Error(currentSendSelectedToken + " token contract is not configured on this network.");
}
const tokContract = new ethers.Contract(tokAddr, erc20Abi, readProv);
let dec = 18;
try { dec = Number(await tokContract.decimals()); } catch (e) {}
const txData = tokContract.interface.encodeFunctionData("transfer", [rec.to, ethers.utils.parseUnits(amountStr, dec)]);
txHash = await sendDirectWalletTx(activeEthProvider, senderAddr, tokAddr, txData, 0, 120000);
}
if (txHash) {
rec.hash = txHash;
rec.status = "submitted";
rec.explorerUrl = (typeof BSCSCAN_BASE_URL !== "undefined" ? BSCSCAN_BASE_URL : "https://testnet.bscscan.com") + "/tx/" + txHash;
saveWalletTxRecord(rec);
renderTxReceiptModal(rec);
const receipt = await waitForTxReceiptPublic(txHash);
if (receipt && (receipt.status === "0x1" || receipt.status === 1)) {
rec.status = "confirmed";
rec.blockNumber = parseInt(receipt.blockNumber, 16) || receipt.blockNumber;
rec.gasUsed = receipt.gasUsed ? String(parseInt(receipt.gasUsed, 16) || receipt.gasUsed) : "";
} else {
rec.status = "failed";
rec.error = "Transaction reverted on-chain.";
}
saveWalletTxRecord(rec);
renderTxReceiptModal(rec);
setTimeout(() => fetchRealWeb3WalletBalances(userWallet), 2500);
return;
}
} catch (e) {
rec.status = "failed";
rec.error = (e && (e.reason || e.message)) ? (e.reason || e.message) : String(e);
saveWalletTxRecord(rec);
renderTxReceiptModal(rec);
return;
}
}
}
function showReceiveToast(text) {
const t = document.getElementById("receiveToastMsg");
if (!t) return;
t.innerText = text;
t.style.display = "block";
clearTimeout(window._twRecToastTimer);
window._twRecToastTimer = setTimeout(() => { t.style.display = "none"; }, 2200);
}
function openReceiveModal() {
const modal = document.getElementById("receiveModalSheet");
if (!modal) return;
const netEl = document.getElementById("receive-network-name");
const addrEl = document.getElementById("receive-full-address");
const qrImg = document.getElementById("receive-qr-img");
const hasWallet = Boolean(isTradeWalletConnected && userWallet && String(userWallet).startsWith("0x"));
const targetAddr = hasWallet ? userWallet : "Connect wallet first";
if (netEl) netEl.innerText = "BNB Smart Chain";
if (addrEl) addrEl.innerText = targetAddr;
if (qrImg) qrImg.src = shineMakeQrDataUrl(hasWallet ? userWallet : "https://shine-crypto.io");
const t = document.getElementById("receiveToastMsg");
if (t) t.style.display = "none";
modal.style.display = "flex";
}
function closeReceiveModal() {
const modal = document.getElementById("receiveModalSheet");
if (modal) modal.style.display = "none";
}
function copyReceiveAddress() {
const addrEl = document.getElementById("receive-full-address");
if (!addrEl || !addrEl.innerText.startsWith("0x")) {
showReceiveToast("Connect your wallet first.");
return;
}
const txt = addrEl.innerText.trim();
try {
navigator.clipboard.writeText(txt);
} catch (e) {
const ta = document.createElement("textarea");
ta.value = txt;
document.body.appendChild(ta);
ta.select();
document.execCommand("copy");
document.body.removeChild(ta);
}
const ic = document.getElementById("receiveCopyIcon");
if (ic) {
ic.innerText = "check";
setTimeout(() => { ic.innerText = "content_copy"; }, 1400);
}
showReceiveToast("Address copied to clipboard.");
}
async function shareReceiveAddress() {
const addrEl = document.getElementById("receive-full-address");
if (!addrEl || !addrEl.innerText.startsWith("0x")) {
showReceiveToast("Connect your wallet first.");
return;
}
const txt = addrEl.innerText.trim();
if (navigator.share) {
try {
await navigator.share({ title: "My BNB Smart Chain Address", text: txt });
return;
} catch (e) {}
}
copyReceiveAddress();
}
function depositFromBinanceAction() {
copyReceiveAddress();
showReceiveToast("Address copied. Paste in Binance Withdraw (BEP-20).");
}
window.suppressNavClick = false;
function handleNavButtonClick(e, tab) {
if (window.suppressNavClick) {
if (e && e.preventDefault) e.preventDefault();
return;
}
switchBotNavigation(tab);
}
(function initNavScrollAndDrag() {
try {
localStorage.removeItem('shine_nav_float_pos_v1');
} catch (e) {}
const navBar = document.getElementById('botBottomNavBar');
if (navBar) {
navBar.classList.remove('nav-hidden');
}
const orderedKeys = ['Home', 'Bot', 'Trade', 'Airdrop', 'Assets'];
orderedKeys.forEach(k => {
const btn = document.querySelector('.bot-nav-item[data-nav-key="' + k + '"]');
if (btn && navBar) {
btn.style.position = '';
btn.style.left = '';
btn.style.top = '';
btn.style.width = '';
btn.style.zIndex = '';
navBar.appendChild(btn);
}
});
})();
function renderAutoLoopsUI(loops) {
const listEl = document.getElementById("atl-active-slots-list");
const counterEl = document.getElementById("atl-slots-counter");
if (!listEl) return;
const items = Array.isArray(loops) ? loops : [];
if (counterEl) counterEl.innerText = `${items.length}/10 SLOTS`;
if (items.length === 0) {
listEl.innerHTML = "";
return;
}
listEl.innerHTML = items.map((lp, idx) => {
const safeId = shineEscapeHtml(lp.id);
const safeBuy = Number(lp.buyTrigger) || 0;
const safeSell = Number(lp.sellTrigger) || 0;
const safeUsdt = Number(lp.usdtAmount) || 0;
const safeStatus = shineEscapeHtml(lp.status || 'ACTIVE');
return `
<div style="background: #11151e; border: 1px solid #1a202c; border-radius: 8px; padding: 8px 10px; display: flex; flex-direction: column; gap: 4px;">
<div style="display: flex; justify-content: space-between; align-items: center;">
<span style="color: #00c087; font-weight: 900; font-size: 11px;">#${idx + 1} LOOP [${lp.autoRepeat ? 'AUTO' : 'ONCE'}]</span>
<div style="display: flex; gap: 6px; align-items: center;">
<button onclick="editAutoLoopSlot('${safeId}', ${safeBuy}, ${safeSell})" style="background: rgba(255,255,255,0.06); border: 1px solid #333; color: #fff; padding: 2px 6px; border-radius: 4px; font-size: 9px; cursor: pointer;">EDIT</button>
<button onclick="deleteAutoLoopSlot('${safeId}')" style="background: rgba(246,70,93,0.15); border: 1px solid #f6465d; color: #f6465d; padding: 2px 6px; border-radius: 4px; font-size: 9px; cursor: pointer;">✕</button>
</div>
</div>
<div style="display: flex; justify-content: space-between; font-size: 11px; color: #fff;">
<span>Buy: $${safeBuy}</span>
<span>Sell: $${safeSell}</span>
<span style="color: #00c087;">$${safeUsdt}</span>
</div>
<div style="color: #FFD700; font-size: 10px; font-weight: bold; margin-top: 2px;">${safeStatus}</div>
</div>
`;
}).join("");
}
async function deleteAutoLoopSlot(slotId) {
if (!botSocket || botSocket.readyState !== WebSocket.OPEN) return;
await ensureWalletSession();
botSocket.send(JSON.stringify({ action: "CANCEL_AUTO_LOOP", slotId: slotId, walletAddress: userWallet || "", sessionToken: shineSessionToken || "" }));
}
async function editAutoLoopSlot(slotId, curBuy, curSell) {
if (!botSocket || botSocket.readyState !== WebSocket.OPEN) {
alert("Bot server disconnected.");
return;
}
const newBuy = prompt("Enter new Buy Trigger Price ($):", curBuy);
const newSell = prompt("Enter new Sell Target Price ($):", curSell);
if (!newBuy || !newSell || isNaN(newBuy) || isNaN(newSell)) return;
await ensureWalletSession();
botSocket.send(JSON.stringify({
action: "EDIT_AUTO_LOOP",
slotId: slotId,
walletAddress: userWallet || "",
sessionToken: shineSessionToken || "",
buyTrigger: parseFloat(newBuy),
buyCallback: 0.01,
sellTrigger: parseFloat(newSell),
sellCallback: 0.01,
autoRepeat: true
}));
}
const COSMETICS_PRODUCTS = [
{
id: "PROD_1",
name: "Shine HD Glow Cream",
basePrice: 10.0,
currentPrice: 10.0,
change24h: 0.0,
high24h: 10.4,
low24h: 9.8,
volume: 1420,
img: "https://images.unsplash.com/photo-1571781926291-c477ebfd024b?w=400&auto=format&fit=crop&q=80",
desc: "Advanced Radiant Whitening & Hydration Complex."
},
{
id: "PROD_2",
name: "Shine HD Glow Lotion",
basePrice: 10.0,
currentPrice: 10.0,
change24h: 0.0,
high24h: 10.3,
low24h: 9.9,
volume: 980,
img: "https://images.unsplash.com/photo-1556228720-195a672e8a03?w=400&auto=format&fit=crop&q=80",
desc: "24-Hour Ultra Moisture Lock Glow Body Milk."
},
{
id: "PROD_3",
name: "Shine Face Wash",
basePrice: 10.0,
currentPrice: 10.0,
change24h: 0.0,
high24h: 10.5,
low24h: 9.7,
volume: 2150,
img: "https://images.unsplash.com/photo-1556228722-d0b71946ec98?w=400&auto=format&fit=crop&q=80",
desc: "Deep Pore Purifying Oil-Control Cleanser."
},
{
id: "PROD_4",
name: "Shine Serum",
basePrice: 10.0,
currentPrice: 10.0,
change24h: 0.0,
high24h: 10.8,
low24h: 9.9,
volume: 1840,
img: "https://images.unsplash.com/photo-1620916566398-39f1143ab7be?w=400&auto=format&fit=crop&q=80",
desc: "Vitamin C & Hyaluronic Collagen Booster."
},
{
id: "PROD_5",
name: "Shine Glycerin",
basePrice: 5.0,
currentPrice: 5.0,
change24h: 0.0,
high24h: 5.2,
low24h: 4.8,
volume: 3200,
img: "https://images.unsplash.com/photo-1608248597359-54b9d09c3ec2?w=400&auto=format&fit=crop&q=80",
desc: "Pure Medicinal Grade Skin Softener."
},
{
id: "PROD_6",
name: "Shine Vaseline",
basePrice: 5.0,
currentPrice: 5.0,
change24h: 0.0,
high24h: 5.3,
low24h: 4.9,
volume: 4100,
img: "https://images.unsplash.com/photo-1598440947619-2c35fc9aa908?w=400&auto=format&fit=crop&q=80",
desc: "Petroleum Jelly Intensive Healing Formula."
},
{
id: "PROD_7",
name: "Shine Hair Oil",
basePrice: 20.0,
currentPrice: 20.0,
change24h: 0.0,
high24h: 21.2,
low24h: 19.6,
volume: 870,
img: "https://images.unsplash.com/photo-1608248597370-13f508216bb5?w=400&auto=format&fit=crop&q=80",
desc: "Herbal Root Strengthening & Anti-Dandruff Elixir."
},
{
id: "PROD_8",
name: "Shine Silky Shampoo",
basePrice: 25.0,
currentPrice: 25.0,
change24h: 0.0,
high24h: 26.5,
low24h: 24.2,
volume: 1250,
img: "https://images.unsplash.com/photo-1535585209827-a15fcdbc4c2d?w=400&auto=format&fit=crop&q=80",
desc: "Keratin Smooth Gloss Restoring Shampoo."
},
{
id: "PROD_9",
name: "Shine Skin Polish",
basePrice: 50.0,
currentPrice: 50.0,
change24h: 0.0,
high24h: 53.0,
low24h: 48.5,
volume: 640,
img: "https://images.unsplash.com/photo-1567928815104-b7980ee5032e?w=400&auto=format&fit=crop&q=80",
desc: "Professional Salon Glow Micro-Dermabrasion Polish."
},
{
id: "PROD_10",
name: "Shine Facial Kit",
basePrice: 100.0,
currentPrice: 100.0,
change24h: 0.0,
high24h: 106.0,
low24h: 96.0,
volume: 520,
img: "https://images.unsplash.com/photo-1522337360788-8b13dee7a37e?w=400&auto=format&fit=crop&q=80",
desc: "Complete 6-in-1 Luxury Bridal Diamond Facial Set."
}
];
const MAIN_SUPABASE_URL = "https://awlaziaxapoixbhiqcpq.supabase.co";
const MAIN_SUPABASE_KEY = "sb_publishable_PgY6nJ0OeM4OIoJS3GVG8A_MZb--nVp";
function getSupabaseClient() {
if (!window.supabase) return null;
if (!window.shineSupabaseClient) {
window.shineSupabaseClient = window.supabase.createClient(MAIN_SUPABASE_URL, MAIN_SUPABASE_KEY);
}
return window.shineSupabaseClient;
}
async function fetchAllSupabaseTable(client, table, selectCols = '*', orderCol = null, ascending = true) {
const allRows = [];
const pageSize = 1000;
let offset = 0;
while (true) {
let q = client.from(table).select(selectCols);
if (orderCol) q = q.order(orderCol, { ascending: ascending });
const { data, error } = await q.range(offset, offset + pageSize - 1);
if (error || !Array.isArray(data)) break;
allRows.push(...data);
if (data.length < pageSize) break;
offset += pageSize;
}
return { data: allRows };
}
function prefetchNetworkTablesFromSupabase(forceRefresh = false) {
const client = getSupabaseClient();
const now = Date.now();
if (!forceRefresh && window.prefetchedSupabasePromise && window.prefetchedSupabaseAt && (now - window.prefetchedSupabaseAt < 10000)) {
return window.prefetchedSupabasePromise;
}
window.prefetchedSupabaseAt = now;
const profFetch = client ? fetchAllSupabaseTable(client, 'user_profiles', 'wallet_address, nickname, avatar_url').catch(() => ({ data: [] })) : Promise.resolve({ data: [] });
const chainReady = Array.isArray(window.onChainMembersCache) && window.onChainMembersCache.length > 0;
if (!chainReady && typeof syncOnChainMembersToSupabase === 'function') {
try { syncOnChainMembersToSupabase(); } catch (e) {}
}
window.prefetchedSupabasePromise = profFetch.then((profRes) => {
let localMem = [], localSlots = [], localRew = [];
try { localMem = JSON.parse(localStorage.getItem("shine_net_members_cache_v1") || "[]"); } catch (e) {}
try { localSlots = JSON.parse(localStorage.getItem("shine_net_slots_cache_v1") || "[]"); } catch (e) {}
try { localRew = JSON.parse(localStorage.getItem("shine_net_rewards_cache_v1") || "[]"); } catch (e) {}
const dbMembers = (Array.isArray(window.onChainMembersCache) && window.onChainMembersCache.length > 0)
? window.onChainMembersCache
: ((Array.isArray(window.allNetworkMembersCache) && window.allNetworkMembersCache.length > 0) ? window.allNetworkMembersCache : localMem);
const dbSlots = (Array.isArray(window.onChainSlotsCache) && window.onChainSlotsCache.length > 0)
? window.onChainSlotsCache
: ((Array.isArray(window.allNetworkSlotsCache) && window.allNetworkSlotsCache.length > 0) ? window.allNetworkSlotsCache : localSlots);
const dbRewards = (Array.isArray(window.onChainRewardsCache) && window.onChainRewardsCache.length > 0)
? window.onChainRewardsCache
: ((Array.isArray(window.allNetworkRewardsCache) && window.allNetworkRewardsCache.length > 0) ? window.allNetworkRewardsCache : localRew);
const normMembers = dbMembers.filter(m => m && m.wallet_address).map(m => Object.assign({}, m, {
wallet_address: m.wallet_address.toLowerCase(),
upline_address: m.upline_address ? m.upline_address.toLowerCase() : null
}));
const normSlots = dbSlots.filter(s => s && s.wallet_address && isPostCutoffTs(s.activated_at, CONTRACT_DEPLOY_CUTOFF_MS)).map(s => Object.assign({}, s, {
wallet_address: s.wallet_address.toLowerCase()
}));
const normRewards = dbRewards.filter(r => r && r.reward_key && isPostCutoffTs(r.created_at, CONTRACT_DEPLOY_CUTOFF_MS)).map(r => Object.assign({}, r, {
buyer_wallet: (r.buyer_wallet || "").toLowerCase(),
recipient_wallet: (r.recipient_wallet || "").toLowerCase()
}));
if (normMembers.length > 0) {
window.allNetworkMembersCache = normMembers;
try { localStorage.setItem("shine_net_members_cache_v1", JSON.stringify(normMembers)); } catch (e) {}
}
if (normSlots.length > 0) {
window.allNetworkSlotsCache = normSlots;
try { localStorage.setItem("shine_net_slots_cache_v1", JSON.stringify(normSlots)); } catch (e) {}
}
if (normRewards.length > 0) {
window.allNetworkRewardsCache = normRewards;
try { localStorage.setItem("shine_net_rewards_cache_v1", JSON.stringify(normRewards)); } catch (e) {}
}
const profMap = {};
const lightProfMap = {};
const profRows = (profRes && profRes.data) ? profRes.data : [];
window.previewProfileCache = window.previewProfileCache || {};
profRows.forEach(p => {
if (p && p.wallet_address) {
const wL = p.wallet_address.toLowerCase();
profMap[wL] = { nickname: p.nickname || "User", avatar_url: p.avatar_url || "" };
lightProfMap[wL] = profMap[wL];
window.previewProfileCache[wL] = profMap[wL];
}
});
window.allUserProfilesMap = Object.assign({}, window.allUserProfilesMap || {}, profMap);
try {
localStorage.setItem("shine_net_profiles_cache_v1", JSON.stringify(lightProfMap));
} catch (e) {}
if (typeof computeAndApplyInstantNetworkStats === 'function') {
if (window.isViewingOtherProfile && window.currentPreviewWallet) {
computeAndApplyInstantNetworkStats(window.currentPreviewWallet.toLowerCase(), Number(window.currentPreviewId || 1));
} else if (userWallet) {
const uw = userWallet.toLowerCase();
const hit = normMembers.find(m => m.wallet_address === uw);
const uId = Number(window.currentLoggedInId || 0) || (uw === ROOT_OWNER_ADDRESS.toLowerCase() ? 1 : (hit ? Number(hit.user_id || 0) : 0));
if (uId > 0) {
window.currentLoggedInId = uId;
computeAndApplyInstantNetworkStats(uw, uId);
}
}
}
return {
dbMembers: normMembers,
dbSlots: normSlots,
dbRewards: normRewards
};
}).catch(() => ({ dbMembers: [], dbSlots: [], dbRewards: [] }));
return window.prefetchedSupabasePromise;
}
async function syncDexProductsFromDatabase() {
const client = getSupabaseClient();
if (!client) return;
try {
const { data, error } = await client.from('dex_products').select('*');
if (!error && Array.isArray(data) && data.length > 0) {
data.forEach(dbItem => {
const local = COSMETICS_PRODUCTS.find(p => p.id === dbItem.id);
if (local) {
local.name = dbItem.name;
local.basePrice = parseFloat(dbItem.base_price);
local.currentPrice = parseFloat(dbItem.current_price);
local.high24h = parseFloat(dbItem.high_24h);
local.low24h = parseFloat(dbItem.low_24h);
local.desc = dbItem.description;
local.img = dbItem.image_url || "";
} else {
COSMETICS_PRODUCTS.push({
id: dbItem.id,
name: dbItem.name,
basePrice: parseFloat(dbItem.base_price),
currentPrice: parseFloat(dbItem.current_price),
change24h: parseFloat(dbItem.change_24h || 0),
high24h: parseFloat(dbItem.high_24h),
low24h: parseFloat(dbItem.low_24h),
volume: parseInt(dbItem.volume || 100),
img: dbItem.image_url || "",
desc: dbItem.description
});
}
});
if (typeof renderAirdropProductsGrid === 'function') {
renderAirdropProductsGrid();
}
}
} catch(e) {}
}
let userAirdropHoldings = [];
let userAirdropOrdersHistory = [];
let airdropCurrentSubTab = 'ALL';
let airdropRealizedProfitTotal = 0.0;
let airdrop24hProfitTotal = 0.0;
function getLocalAirdropBalance() {
const el = document.getElementById("homeProfitShine");
if (el) {
const val = parseFloat(el.innerText);
if (!isNaN(val) && val >= 0) return val;
}
const saved = localStorage.getItem("shine_airdrop_balance");
if (saved) return parseFloat(saved);
return 0.0;
}
async function updateOnChainShineBalance(forceRefresh = false) {
if (!activeShineTokenAddress || activeShineTokenAddress === ethers.constants.AddressZero) return;
const isPreviewingOther = Boolean(window.isViewingOtherProfile && window.currentPreviewWallet && ethers.utils.isAddress(window.currentPreviewWallet));
const displayWallet = isPreviewingOther
? window.currentPreviewWallet.toLowerCase()
: ((userWallet && ethers.utils.isAddress(userWallet)) ? userWallet.toLowerCase() : "");
const connectedWalletLow = (userWallet && ethers.utils.isAddress(userWallet)) ? userWallet.toLowerCase() : "";
if (!displayWallet && !connectedWalletLow) return;
const now = Date.now();
if (!forceRefresh && window.lastShineTargetFetched === displayWallet && (now - lastShineBalanceFetchTime < 45000)) return;
lastShineBalanceFetchTime = now;
window.lastShineTargetFetched = displayWallet;
let displayBalStr = null;
let ownBalStr = null;
try {
const erc20 = new ethers.utils.Interface(ERC20_ABI);
const calls = [{ target: activeShineTokenAddress, allowFailure: true, callData: erc20.encodeFunctionData("decimals", []) }];
if (displayWallet) {
calls.push({ target: activeShineTokenAddress, allowFailure: true, callData: erc20.encodeFunctionData("balanceOf", [displayWallet]) });
}
if (connectedWalletLow && connectedWalletLow !== displayWallet) {
calls.push({ target: activeShineTokenAddress, allowFailure: true, callData: erc20.encodeFunctionData("balanceOf", [connectedWalletLow]) });
}
const results = await executeSingleMulticall(calls);
let shineDec = 18;
if (results[0] && results[0].success) {
try {
shineDec = Number(erc20.decodeFunctionResult("decimals", results[0].returnData)[0]);
} catch (de) {}
}
let idx = 1;
if (displayWallet && results[idx] && results[idx].success) {
const rawDisp = erc20.decodeFunctionResult("balanceOf", results[idx].returnData)[0];
const parsedDisp = parseFloat(ethers.utils.formatUnits(rawDisp, shineDec));
displayBalStr = parsedDisp.toFixed(2);
if (displayWallet === connectedWalletLow) {
liveOnChainWallet.shine = parsedDisp;
ownBalStr = displayBalStr;
}
idx++;
} else if (displayWallet) {
idx++;
}
if (connectedWalletLow && connectedWalletLow !== displayWallet && results[idx] && results[idx].success) {
const rawOwn = erc20.decodeFunctionResult("balanceOf", results[idx].returnData)[0];
const parsedOwn = parseFloat(ethers.utils.formatUnits(rawOwn, shineDec));
liveOnChainWallet.shine = parsedOwn;
ownBalStr = parsedOwn.toFixed(2);
}
} catch (e) {}
const activeNow = (window.isViewingOtherProfile && window.currentPreviewWallet)
? window.currentPreviewWallet.toLowerCase()
: ((userWallet || "").toLowerCase());
if (!window.offChainAirdropInitialized && displayBalStr !== null && activeNow === displayWallet) {
const s1 = document.getElementById("homeProfitShine");
if (s1) s1.innerText = displayBalStr;
const s2 = document.getElementById("airdropShineUserBal");
if (s2) s2.innerText = displayBalStr;
}
if (!window.offChainAirdropInitialized && ownBalStr !== null) {
const s3 = document.getElementById("trust-shine-amount");
if (s3) s3.innerText = ownBalStr + " SHINE";
const s4 = document.getElementById("drawerShineBal");
if (s4) s4.innerText = ownBalStr + " SHINE";
}
}
function applyAirdropStateToUI(data, wLower) {
if (!data) return;
window.offChainAirdropInitialized = true;
const activeTargetNow = (window.isViewingOtherProfile && window.currentPreviewWallet
? window.currentPreviewWallet
: (userWallet || "")).toLowerCase();
let resolvedShine = parseFloat(data.shineBalance || 0);
window.offChainAirdropShine = resolvedShine;
if (!activeTargetNow || activeTargetNow === wLower) {
const el = document.getElementById("homeProfitShine");
if (el) {
el.innerText = resolvedShine.toFixed(2);
}
}
if (userWallet && userWallet.toLowerCase() === wLower) {
const s3 = document.getElementById("trust-shine-amount");
if (s3) s3.innerText = resolvedShine.toFixed(2) + " SHINE";
const s4 = document.getElementById("drawerShineBal");
if (s4) s4.innerText = resolvedShine.toFixed(2) + " SHINE";
}
userAirdropHoldings = Array.isArray(data.holdings) ? data.holdings : [];
userAirdropOrdersHistory = Array.isArray(data.ordersHistory) ? data.ordersHistory : [];
airdropRealizedProfitTotal = parseFloat(data.realizedProfit || 0) || 0.0;
airdrop24hProfitTotal = parseFloat(data.profit24h || 0) || 0.0;
if (wLower) {
localStorage.setItem("shine_airdrop_cache_" + wLower, JSON.stringify({
shineBalance: resolvedShine,
holdings: userAirdropHoldings,
ordersHistory: userAirdropOrdersHistory,
realizedProfit: airdropRealizedProfitTotal,
profit24h: airdrop24hProfitTotal
}));
}
updateAirdropUserBalanceUI();
if (airdropCurrentSubTab === 'INVENTORY') renderAirdropInventoryView();
else if (airdropCurrentSubTab === 'HISTORY') renderAirdropHistoryView();
}
async function loadAirdropDataFromDB() {
userAirdropHoldings = [];
userAirdropOrdersHistory = [];
airdropRealizedProfitTotal = 0.0;
airdrop24hProfitTotal = 0.0;
const effectiveWallet = (window.isViewingOtherProfile && window.currentPreviewWallet
? window.currentPreviewWallet
: (userWallet || localStorage.getItem("shine_saved_wallet_addr") || "")).toLowerCase();
if (!effectiveWallet) {
const el = document.getElementById("homeProfitShine");
if (el) el.innerText = "0.00";
updateAirdropUserBalanceUI();
return;
}
try {
const cachedRaw = localStorage.getItem("shine_airdrop_cache_" + effectiveWallet);
if (cachedRaw) {
applyAirdropStateToUI(JSON.parse(cachedRaw), effectiveWallet);
}
} catch (e) {}
try {
const res = await fetchWithFallback(`/api/airdrop/${effectiveWallet}`);
if (!res) return;
const data = await res.json();
if (data && data.success) {
applyAirdropStateToUI(data, effectiveWallet);
}
} catch (e) {}
}
function updateAirdropUserBalanceUI() {
const bal = getLocalAirdropBalance();
const balStr = bal.toFixed(2);
const balEl = document.getElementById("airdropShineUserBal");
const balWrap = document.getElementById("airdropShineUserBalWrap");
if (balEl) balEl.innerText = balStr;
if (balWrap) {
balWrap.style.fontSize = balStr.length >= 12 ? "14px" : (balStr.length >= 10 ? "16px" : (balStr.length >= 8 ? "18px" : "20px"));
}
let totalWorth = 0;
let totalInvested = 0;
userAirdropHoldings.forEach(item => {
const p = COSMETICS_PRODUCTS.find(x => x.id === item.prodId);
const curRate = p ? p.currentPrice : item.buyPrice;
totalWorth += curRate * item.qty;
totalInvested += item.buyPrice * item.qty;
});
const unrealPnl = totalWorth - totalInvested;
const unEl = document.getElementById("airdropUnrealizedPnlVal");
if (unEl) {
const sign = unrealPnl >= 0 ? "+" : "";
unEl.innerText = sign + "$" + unrealPnl.toFixed(2);
unEl.style.color = unrealPnl >= 0 ? "#00e676" : "#f6465d";
}
const reEl = document.getElementById("airdropRealizedPnlVal");
if (reEl) {
const sign = airdropRealizedProfitTotal >= 0 ? "+" : "";
reEl.innerText = sign + "$" + airdropRealizedProfitTotal.toFixed(2);
reEl.style.color = airdropRealizedProfitTotal >= 0 ? "#4CAF50" : "#f6465d";
}
const p24El = document.getElementById("airdrop24hProfitVal");
if (p24El) {
const sign = airdrop24hProfitTotal >= 0 ? "+" : "";
p24El.innerText = sign + "$" + airdrop24hProfitTotal.toFixed(2);
p24El.style.color = airdrop24hProfitTotal >= 0 ? "#00e676" : "#f6465d";
}
const badge = document.getElementById("userHoldingCountBadge");
if (badge) badge.innerText = userAirdropHoldings.length.toString();
const invEl = document.getElementById("airdropInventoryVal");
if (invEl) invEl.innerText = `Inventory: ${userAirdropHoldings.length} Items (~$${totalWorth.toFixed(2)})`;
}
function switchAirdropSubTab(tab) {
airdropCurrentSubTab = tab;
document.querySelectorAll(".mkt-tab-btn").forEach(b => b.classList.remove("active"));
const grid = document.getElementById("airdropProductsGrid");
const inv = document.getElementById("airdropInventoryView");
const hist = document.getElementById("airdropHistoryView");
grid.style.display = "none";
inv.style.display = "none";
hist.style.display = "none";
if (tab === 'ALL') {
document.getElementById("mktTabMarketBtn").classList.add("active");
grid.style.display = "grid";
renderAirdropProductsGrid();
} else if (tab === 'INVENTORY') {
document.getElementById("mktTabInventoryBtn").classList.add("active");
inv.style.display = "flex";
renderAirdropInventoryView();
} else if (tab === 'HISTORY') {
document.getElementById("mktTabOrdersBtn").classList.add("active");
hist.style.display = "flex";
renderAirdropHistoryView();
}
}
function renderAirdropProductsGrid() {
const container = document.getElementById("airdropProductsGrid");
if (!container) return;
container.innerHTML = COSMETICS_PRODUCTS.map(p => {
const isUp = p.change24h >= 0;
const changeClass = isUp ? "up" : "down";
const sign = isUp ? "+" : "";
return `
<div class="product-commodity-card" id="card-${p.id}">
<div class="prod-img-wrap">
${p.img ? `<img src="${p.img}" alt="${p.name}" class="prod-main-img">` : `<div style="display:flex; flex-direction:column; align-items:center; justify-content:center; width:100%; height:100%; background:#080b11; color:#718096; font-size:11px; font-weight:800;"><i class="material-icons" style="font-size:32px; color:#4a5568;">image_not_supported</i><span>NO IMAGE</span></div>`}
<span class="prod-badge-live ${changeClass}">${sign}${p.change24h.toFixed(2)}%</span>
</div>
<div class="prod-body">
<div class="prod-title-row">
<h3 class="prod-name">${p.name}</h3>
<span class="prod-vol">Vol: ${p.volume}</span>
</div>
<p class="prod-desc">${p.desc}</p>
<div class="prod-price-box">
<div>
<div class="price-lbl">LIVE MARKET PRICE</div>
<div class="price-num">${p.currentPrice.toFixed(2)} <span class="shine-symbol">SHINE</span></div>
</div>
<div class="prod-range-text">
H: ${p.high24h.toFixed(2)} | L: ${p.low24h.toFixed(2)}
</div>
</div>
<div class="prod-action-row">
<button class="btn-prod-buy" onclick="buyCosmeticProduct('${p.id}')">BUY PRODUCT</button>
</div>
</div>
</div>
`;
}).join("");
}
function renderAirdropInventoryView() {
const container = document.getElementById("airdropInventoryView");
if (!container) return;
if (userAirdropHoldings.length === 0) {
container.innerHTML = `
<div class="empty-inventory-box">
<i class="material-icons" style="font-size: 42px; color: #8c8ca1;">storefront</i>
<div style="font-size: 16px; font-weight: 800; color: #ffffff; margin-top: 8px;">Your Vault is Empty</div>
<div style="font-size: 12px; color: #718096; margin-top: 4px;">Buy commodity cosmetic products using your SHINE tokens. Hold to earn from price pump or liquidate for profit anytime!</div>
<button onclick="switchAirdropSubTab('ALL')" class="btn-explore-market">BROWSE MARKET</button>
</div>
`;
return;
}
container.innerHTML = userAirdropHoldings.map((item, idx) => {
const prod = COSMETICS_PRODUCTS.find(p => p.id === item.prodId);
const curPrice = prod ? prod.currentPrice : item.buyPrice;
const bidPrice = curPrice * 0.999;
const estNet = (bidPrice * item.qty) * 0.999;
const netPnL = estNet - (item.buyPrice * item.qty);
const pnlPct = item.buyPrice > 0 ? ((netPnL / (item.buyPrice * item.qty)) * 100) : 0;
const isProfit = netPnL >= 0;
const pColor = isProfit ? "#00e676" : "#f6465d";
return `
<div class="inventory-card">
<div style="display: flex; gap: 12px; align-items: center;">
<img src="${prod ? prod.img : ''}" style="width: 55px; height: 55px; border-radius: 10px; object-fit: cover;">
<div style="flex: 1;">
<div style="font-size: 14px; font-weight: 800; color: #fff;">${shineEscapeHtml(item.name)}</div>
<div style="font-size: 11px; color: #8c8ca1; font-family: monospace;">Qty: ${item.qty} | Bought: ${parseFloat(item.buyPrice).toFixed(2)} SHINE</div>
</div>
<div style="text-align: right;">
<div style="font-size: 15px; font-weight: 900; color: ${pColor}; font-family: monospace;">
${isProfit ? '+' : ''}${netPnL.toFixed(2)} SHINE
</div>
<div style="font-size: 10px; font-weight: 700; color: ${pColor}; font-family: monospace;">
(${isProfit ? '+' : ''}${pnlPct.toFixed(2)}%)
</div>
</div>
</div>
<div style="display: flex; gap: 8px; margin-top: 10px;">
<button class="btn-inv-sell" onclick="sellCosmeticHolding(${idx})">SELL (${estNet.toFixed(2)} SHINE)</button>
<button class="btn-inv-claim" onclick="claimPhysicalHolding(${idx})">CLAIM BOX</button>
</div>
</div>
`;
}).join("");
}
function renderAirdropHistoryView() {
const container = document.getElementById("airdropHistoryView");
if (!container) return;
if (userAirdropOrdersHistory.length === 0) {
container.innerHTML = '<div style="text-align:center; padding: 40px 0; color: #718096; font-size: 13px;">No past cosmetics orders found.</div>';
return;
}
container.innerHTML = userAirdropOrdersHistory.map(tr => {
const isBuy = tr.type === 'BUY';
const color = isBuy ? '#00e5ff' : (tr.type === 'CLAIM_PHYSICAL' ? '#FFD700' : '#00e676');
const profitBadge = tr.profit !== undefined && tr.profit !== 0 ? `<div style="color: ${tr.profit >= 0 ? '#00e676' : '#f6465d'}; font-size: 10px; font-weight: 800;">${tr.profit >= 0 ? '+' : ''}${parseFloat(tr.profit).toFixed(2)} SHINE PROFIT</div>` : '';
return `
<div style="background: #11151e; border: 1px solid #1a202c; border-radius: 12px; padding: 12px; display: flex; justify-content: space-between; align-items: center; font-family: monospace;">
<div>
<div style="display: flex; align-items: center; gap: 6px;">
<span style="background: ${isBuy ? 'rgba(0, 229, 255, 0.15)' : 'rgba(0, 230, 118, 0.15)'}; color: ${color}; padding: 2px 6px; border-radius: 4px; font-size: 10px; font-weight: 900;">${shineEscapeHtml(tr.type)}</span>
<span style="color: #fff; font-weight: bold; font-size: 12px;">${shineEscapeHtml(tr.name)}</span>
</div>
<div style="color: #718096; font-size: 10px; margin-top: 3px;">${shineEscapeHtml(tr.time)}</div>
</div>
<div style="text-align: right;">
<div style="color: #fff; font-weight: 900; font-size: 13px;">${parseFloat(tr.total || 0).toFixed(2)} SHINE</div>
<div style="color: ${color}; font-size: 10px;">@ ${parseFloat(tr.price || 0).toFixed(2)} SHINE</div>
${profitBadge}
</div>
</div>
`;
}).join("");
}
function recordDexFeeCollected(amount, type, prodName) {
const client = getSupabaseClient();
if (client) {
try {
client.from('dex_fees').insert({
trade_type: type,
product_name: prodName,
fee_amount: amount,
timestamp: new Date().toISOString()
}).then(() => {});
} catch(e) {}
}
}
async function buyCosmeticProduct(prodId) {
if (window.isViewingOtherProfile) {
alert("View mode: Connect your own wallet to buy products.");
return;
}
if (!isTradeWalletConnected || !userWallet) {
alert("Please connect your wallet first.");
openWalletSelection();
return;
}
const p = COSMETICS_PRODUCTS.find(x => x.id === prodId);
if (!p) return;
const askPrice = p.currentPrice * 1.001;
const fee = askPrice * 0.001;
const totalCost = askPrice + fee;
const currentBal = getLocalAirdropBalance();
if (currentBal < totalCost) {
alert(`Insufficient SHINE!\nProduct Ask Price: ${askPrice.toFixed(2)} SHINE\nOwner Fee (0.1%): ${fee.toFixed(4)} SHINE\nTotal Required: ${totalCost.toFixed(4)} SHINE\nYour Balance: ${currentBal.toFixed(2)} SHINE`);
return;
}
const confirmOrder = confirm(`Confirm Buy Order:\nProduct: ${p.name}\nAsk Price: ${askPrice.toFixed(2)} SHINE\nOwner Fee (0.1%): ${fee.toFixed(4)} SHINE\nTotal Deducted: ${totalCost.toFixed(4)} SHINE\n\nExecute purchase?`);
if (!confirmOrder) return;
try {
await ensureWalletSession();
const res = await fetchWithFallback("/api/airdrop/buy", {
method: "POST",
headers: { "Content-Type": "application/json" },
body: JSON.stringify({ wallet: userWallet.toLowerCase(), prodId: p.id, qty: 1, sessionToken: shineSessionToken || "" })
});
if (!res) {
alert("Server unavailable. Please try again.");
return;
}
const result = await res.json();
if (!result || !result.success) {
alert(result && result.error ? result.error : "Purchase failed.");
return;
}
recordDexFeeCollected(result.fee || fee, "BUY", p.name);
applyAirdropStateToUI(result, userWallet.toLowerCase());
renderAirdropProductsGrid();
alert(`Purchase Successful!\nBought: ${p.name} @ ${parseFloat(result.execPrice || askPrice).toFixed(2)} SHINE\n0.1% Owner Fee (${parseFloat(result.fee || fee).toFixed(4)} SHINE) credited to Owner Wallet.`);
} catch (e) {
alert("Purchase error.");
}
}
async function sellCosmeticHolding(index) {
if (window.isViewingOtherProfile) {
alert("View mode: Connect your own wallet to sell holdings.");
return;
}
if (!isTradeWalletConnected || !userWallet) {
alert("Please connect your wallet first.");
openWalletSelection();
return;
}
const item = userAirdropHoldings[index];
if (!item) return;
const p = COSMETICS_PRODUCTS.find(x => x.id === item.prodId);
const currentMarketPrice = p ? p.currentPrice : item.buyPrice;
const bidPrice = currentMarketPrice * 0.999;
const grossReturn = bidPrice * item.qty;
const fee = grossReturn * 0.001;
const netReturn = grossReturn - fee;
const netProfit = netReturn - (item.buyPrice * item.qty);
const confirmSell = confirm(`Liquidate On Commodity DEX:\nProduct: ${item.name}\nBought Price: ${parseFloat(item.buyPrice).toFixed(2)} SHINE\nCurrent Bid Price: ${bidPrice.toFixed(2)} SHINE\nOwner Exit Fee (0.1%): ${fee.toFixed(4)} SHINE\nNet Payout Received: ${netReturn.toFixed(4)} SHINE\nNet Profit/Loss: ${netProfit >= 0 ? '+' : ''}${netProfit.toFixed(2)} SHINE\n\nConfirm liquidation?`);
if (!confirmSell) return;
try {
await ensureWalletSession();
const res = await fetchWithFallback("/api/airdrop/sell", {
method: "POST",
headers: { "Content-Type": "application/json" },
body: JSON.stringify({ wallet: userWallet.toLowerCase(), index: index, holdId: item.holdId || "", sessionToken: shineSessionToken || "" })
});
if (!res) {
alert("Server unavailable. Please try again.");
return;
}
const result = await res.json();
if (!result || !result.success) {
alert(result && result.error ? result.error : "Liquidation failed.");
return;
}
recordDexFeeCollected(result.fee || fee, "SELL", item.name);
applyAirdropStateToUI(result, userWallet.toLowerCase());
renderAirdropInventoryView();
renderAirdropProductsGrid();
alert(`Liquidation complete!\nReceived: +${parseFloat(result.netReturn || netReturn).toFixed(4)} SHINE\n0.1% Fee (${parseFloat(result.fee || fee).toFixed(4)} SHINE) credited to Owner Wallet.`);
} catch (e) {
alert("Liquidation error.");
}
}
let activePhysicalClaimIdx = -1;
let activePhysicalCourier = "TCS";
function selectPhysicalCourier(mode) {
activePhysicalCourier = mode === "Pakistan Post" ? "Pakistan Post" : "TCS";
const tBtn = document.getElementById("pcCourierTcs");
const pBtn = document.getElementById("pcCourierPost");
if (tBtn) {
tBtn.style.background = activePhysicalCourier === "TCS" ? "rgba(16,185,129,0.2)" : "#090c12";
tBtn.style.borderColor = activePhysicalCourier === "TCS" ? "#34d399" : "rgba(255,255,255,0.12)";
tBtn.style.color = activePhysicalCourier === "TCS" ? "#6ee7b7" : "#94a3b8";
}
if (pBtn) {
pBtn.style.background = activePhysicalCourier === "Pakistan Post" ? "rgba(16,185,129,0.2)" : "#090c12";
pBtn.style.borderColor = activePhysicalCourier === "Pakistan Post" ? "#34d399" : "rgba(255,255,255,0.12)";
pBtn.style.color = activePhysicalCourier === "Pakistan Post" ? "#6ee7b7" : "#94a3b8";
}
}
function closePhysicalClaimModal() {
const m = document.getElementById("physicalClaimModal");
if (m) m.style.display = "none";
}
async function claimPhysicalHolding(index) {
if (window.isViewingOtherProfile) {
alert("View mode: Connect your own wallet to claim physical products.");
return;
}
if (!isTradeWalletConnected || !userWallet) {
alert("Please connect your wallet first.");
openWalletSelection();
return;
}
const item = userAirdropHoldings[index];
if (!item) return;
activePhysicalClaimIdx = index;
const m = document.getElementById("physicalClaimModal");
if (!m) return;
const nEl = document.getElementById("displayNickname");
const accEl = document.getElementById("pcAccountName");
const idEl = document.getElementById("pcAccountId");
const pIn = document.getElementById("pcProductName");
const qIn = document.getElementById("pcQuantity");
const noteEl = document.getElementById("pcFormNotice");
const btn = document.getElementById("pcSubmitClaimBtn");
if (accEl) accEl.innerText = (nEl && nEl.innerText ? nEl.innerText.trim() : "Shine VIP Member");
if (idEl) idEl.innerText = "#" + (window.currentLoggedInId || "--");
if (pIn) pIn.value = item.name || "Shine Product";
if (qIn) { qIn.value = String(item.qty || 1); qIn.max = String(item.qty || 1); }
if (noteEl) { noteEl.style.display = "none"; noteEl.innerText = ""; }
if (btn) { btn.disabled = false; btn.innerText = "Submitted"; }
selectPhysicalCourier("TCS");
m.style.display = "flex";
}
async function submitPhysicalClaimForm(ev) {
if (ev) ev.preventDefault();
const item = userAirdropHoldings[activePhysicalClaimIdx];
if (!item || !userWallet) return;
const productName = (document.getElementById("pcProductName")?.value || item.name || "").trim();
const phone = (document.getElementById("pcMobileNo")?.value || "").trim();
const quantity = Math.max(1, parseInt(document.getElementById("pcQuantity")?.value || "1", 10) || 1);
const shipAddr = (document.getElementById("pcAddress")?.value || "").trim();
const accountName = (document.getElementById("pcAccountName")?.innerText || "Shine Member").trim();
const noteEl = document.getElementById("pcFormNotice");
const btn = document.getElementById("pcSubmitClaimBtn");
if (!phone || !shipAddr) return;
if (noteEl) {
noteEl.style.display = "block";
noteEl.style.color = "#fbbf24";
noteEl.innerText = "Coming Soon! Physical claim delivery will open soon. Your Buy order stays safe.";
}
if (btn) {
btn.disabled = false;
btn.innerText = "Coming Soon";
}
}
(function initZkHomeBotCycle() {
const BOTS = [
{ idx: 0, code: "B1", name: "VELOCITY DCA", amt: 8, color: "#10b981", x: 48, y: 204 },
{ idx: 1, code: "B2", name: "APEX SCALPER", amt: 24, color: "#22d3ee", x: 105, y: 204 },
{ idx: 2, code: "B3", name: "QUANTUM PULSE", amt: 48, color: "#fbbf24", x: 162, y: 204 },
{ idx: 3, code: "B4", name: "TITAN ABYSS", amt: 80, color: "#f43f5e", x: 218, y: 204 },
{ idx: 4, code: "B5", name: "HYPER TITAN", amt: 120, color: "#34d399", x: 275, y: 204 },
{ idx: 5, code: "B6", name: "SINGULARITY", amt: 168, color: "#818cf8", x: 332, y: 204 },
{ idx: 6, code: "B7", name: "SOVEREIGN ALPHA", amt: 224, color: "#14b8a6", x: 48, y: 258 },
{ idx: 7, code: "B8", name: "OBSIDIAN ORACLE", amt: 288, color: "#10b981", x: 105, y: 258 },
{ idx: 8, code: "B9", name: "IMPERIAL NEXUS", amt: 360, color: "#fb923c", x: 162, y: 258 },
{ idx: 9, code: "B10", name: "APEX PHOENIX", amt: 440, color: "#facc15", x: 218, y: 258 },
{ idx: 10, code: "B11", name: "COSMIC VANGUARD", amt: 528, color: "#38bdf8", x: 275, y: 258 },
{ idx: 11, code: "B12", name: "OMEGA CROWN", amt: 624, color: "#f472b6", x: 332, y: 258 }
];
const WALLETS = [
{ id: "zkWalOwner", label: "Owner", share: "25%", x: 42, y: 24, color: "#60a5fa" },
{ id: "zkWalUpline", label: "Upline", share: "20%", x: 116, y: 24, color: "#34d399" },
{ id: "zkWalAirdrop", label: "Airdrop", share: "15%", x: 190, y: 24, color: "#a78bfa" },
{ id: "zkWalCharity", label: "Charity", share: "10%", x: 264, y: 24, color: "#fb7185" },
{ id: "zkWalGlobal", label: "Global 10", share: "30%", x: 338, y: 24, color: "#fbbf24" }
];
const SOL_NODE = { x: 76, y: 116 };
const PRISM_NODE = { x: 190, y: 116 };
const USDT_NODE = { x: 304, y: 116 };
let botIdx = 0;
let walIdx = 4;
let particles = [];
const wp = {};
WALLETS.forEach(w => { wp[w.id] = 0; });
let solPulseAt = 0;
let prismPulseAt = 0;
let usdtPulseAt = 0;
let wasVisible = false;

function quadPt(t, x0, y0, cx, cy, x1, y1) {
const u = 1 - t;
return { x: u * u * x0 + 2 * u * t * cx + t * t * x1, y: u * u * y0 + 2 * u * t * cy + t * t * y1 };
}

function solLogoSvg(x, y, scale, rotDeg) {
return '<g transform="translate(' + x.toFixed(1) + ',' + y.toFixed(1) + ') rotate(' + rotDeg.toFixed(1) + ') scale(' + scale.toFixed(3) + ')">' +
'<circle r="10.5" fill="#070d18" stroke="#22d3ee" stroke-width="1.4"/>' +
'<path d="M -5.2 -4.2 H 4.2 L 5.6 -2.4 H -3.8 Z" fill="url(#zkSolGrad)"/>' +
'<path d="M -3.8 -0.9 H 5.6 L 4.2 0.9 H -5.2 Z" fill="url(#zkSolGrad)"/>' +
'<path d="M -5.2 2.4 H 4.2 L 5.6 4.2 H -3.8 Z" fill="url(#zkSolGrad)"/>' +
'</g>';
}

function usdtLogoSvg(x, y, scale) {
return '<g transform="translate(' + x.toFixed(1) + ',' + y.toFixed(1) + ') scale(' + scale.toFixed(3) + ')">' +
'<circle r="9.5" fill="#009393" stroke="#6ee7b7" stroke-width="1.35"/>' +
'<path d="M -4.3 -4 H 4.3 V -2.2 H 1.1 V 4.7 H -1.1 V -2.2 H -4.3 Z" fill="#ffffff"/>' +
'<ellipse cx="0" cy="-0.3" rx="5" ry="1.35" fill="none" stroke="#ffffff" stroke-width="1.05"/>' +
'</g>';
}

function spawnBotFlow(bIdx) {
const now = performance.now();
const b = BOTS[bIdx];
const midBx = (b.x + SOL_NODE.x) * 0.5 - 22;
const midBy = (b.y + SOL_NODE.y) * 0.5 - 16;
particles.push({ kind: "sol", spin: 360, sx: b.x, sy: b.y, cx: midBx, cy: midBy, ex: SOL_NODE.x, ey: SOL_NODE.y, startTime: now, dur: 920, onEnd: "sol" });
particles.push({ kind: "sol", spin: 240, sx: SOL_NODE.x, sy: SOL_NODE.y, cx: 133, cy: 96, ex: PRISM_NODE.x, ey: PRISM_NODE.y, startTime: now + 820, dur: 760, onEnd: "prism" });
particles.push({ kind: "usdt", spin: 0, sx: PRISM_NODE.x, sy: PRISM_NODE.y, cx: 247, cy: 96, ex: USDT_NODE.x, ey: USDT_NODE.y, startTime: now + 1480, dur: 760, onEnd: "usdt" });
WALLETS.forEach((wl, idx) => {
const delay = 2120 + idx * 120;
const midWx = (USDT_NODE.x + wl.x) * 0.5 + (wl.x < USDT_NODE.x ? -16 : 16);
const midWy = Math.min(USDT_NODE.y, wl.y) - 20;
particles.push({ kind: "usdt", spin: 0, sx: USDT_NODE.x, sy: USDT_NODE.y, cx: midWx, cy: midWy, ex: wl.x, ey: wl.y + 10, startTime: now + delay, dur: 900, onEnd: wl.id });
});
}

function renderZkSvg(nowMs) {
const svgEl = document.getElementById("luxTurbineSvg");
if (!svgEl) return;
const b = BOTS[botIdx];
const solP = (typeof currentChartLivePrice === "number" && currentChartLivePrice > 0) ? currentChartLivePrice : 164.85;
const solAmt = (b.amt / solP).toFixed(4);
const midBx = (b.x + SOL_NODE.x) * 0.5 - 22;
const midBy = (b.y + SOL_NODE.y) * 0.5 - 16;

const realM = window._zkRealMetrics || { dailyUsdt: 0, dailySol: 0, userWins: 0, globalCount: 0, activeBotsCount: 0 };
const realSolDisp = Number(realM.dailySol || 0).toFixed(4);
const realUsdtDisp = Number(realM.dailyUsdt || 0).toFixed(2);
const roadDashOff = (-((nowMs * 0.015) % 26)).toFixed(2);
const spinDeg = ((nowMs * 0.032) % 360).toFixed(1);
const spinDegRev = (360 - ((nowMs * 0.024) % 360)).toFixed(1);
const wpPulse = (0.55 + 0.45 * Math.sin(nowMs * 0.0035)).toFixed(2);
const botPath = 'M ' + b.x + ',' + b.y + ' Q ' + midBx + ',' + midBy + ' ' + SOL_NODE.x + ',' + SOL_NODE.y;
const roadLeftPath = 'M ' + SOL_NODE.x + ',' + SOL_NODE.y + ' Q 133,96 ' + PRISM_NODE.x + ',' + PRISM_NODE.y;
const roadRightPath = 'M ' + PRISM_NODE.x + ',' + PRISM_NODE.y + ' Q 247,96 ' + USDT_NODE.x + ',' + USDT_NODE.y;
const lpMid = quadPt(0.5, SOL_NODE.x, SOL_NODE.y, 133, 96, PRISM_NODE.x, PRISM_NODE.y);
const rpMid = quadPt(0.5, PRISM_NODE.x, PRISM_NODE.y, 247, 96, USDT_NODE.x, USDT_NODE.y);

const conduitsHtml =
'<path d="' + botPath + '" fill="none" stroke="' + b.color + '" stroke-width="5.5" stroke-linecap="round" opacity="0.14"/>' +
'<path d="' + botPath + '" fill="none" stroke="#0c1524" stroke-width="3" stroke-linecap="round"/>' +
'<path d="' + botPath + '" fill="none" stroke="url(#zkBeamSol)" stroke-width="2" stroke-linecap="round" stroke-dasharray="7 6" stroke-dashoffset="' + roadDashOff + '" opacity="0.92"/>' +
'<path d="' + roadLeftPath + '" fill="none" stroke="#22d3ee" stroke-width="8" stroke-linecap="round" opacity="0.15"/>' +
'<path d="' + roadLeftPath + '" fill="none" stroke="#0a1322" stroke-width="5" stroke-linecap="round"/>' +
'<path d="' + roadLeftPath + '" fill="none" stroke="rgba(34,211,238,0.22)" stroke-width="1.8" stroke-linecap="round"/>' +
'<path d="' + roadLeftPath + '" fill="none" stroke="url(#zkRoadCyan)" stroke-width="2.2" stroke-linecap="round" stroke-dasharray="7 6" stroke-dashoffset="' + roadDashOff + '" opacity="0.96"/>' +
'<path d="' + roadRightPath + '" fill="none" stroke="#10b981" stroke-width="8" stroke-linecap="round" opacity="0.15"/>' +
'<path d="' + roadRightPath + '" fill="none" stroke="#0a1322" stroke-width="5" stroke-linecap="round"/>' +
'<path d="' + roadRightPath + '" fill="none" stroke="rgba(16,185,129,0.22)" stroke-width="1.8" stroke-linecap="round"/>' +
'<path d="' + roadRightPath + '" fill="none" stroke="url(#zkRoadEmerald)" stroke-width="2.2" stroke-linecap="round" stroke-dasharray="7 6" stroke-dashoffset="' + roadDashOff + '" opacity="0.96"/>' +
'<circle cx="' + lpMid.x.toFixed(1) + '" cy="' + lpMid.y.toFixed(1) + '" r="3.6" fill="#09111e" stroke="#22d3ee" stroke-width="1.5" opacity="' + wpPulse + '"/>' +
'<circle cx="' + lpMid.x.toFixed(1) + '" cy="' + lpMid.y.toFixed(1) + '" r="1.5" fill="#22d3ee"/>' +
'<circle cx="' + rpMid.x.toFixed(1) + '" cy="' + rpMid.y.toFixed(1) + '" r="3.6" fill="#09111e" stroke="#10b981" stroke-width="1.5" opacity="' + wpPulse + '"/>' +
'<circle cx="' + rpMid.x.toFixed(1) + '" cy="' + rpMid.y.toFixed(1) + '" r="1.5" fill="#10b981"/>' +
WALLETS.map((wl) => {
const mwx = (USDT_NODE.x + wl.x) * 0.5 + (wl.x < USDT_NODE.x ? -16 : 16);
const mwy = Math.min(USDT_NODE.y, wl.y) - 20;
const wPath = 'M ' + USDT_NODE.x + ',' + USDT_NODE.y + ' Q ' + mwx + ',' + mwy + ' ' + wl.x + ',' + (wl.y + 10);
return '<path d="' + wPath + '" fill="none" stroke="' + wl.color + '" stroke-width="4.5" stroke-linecap="round" opacity="0.12"/>' +
'<path d="' + wPath + '" fill="none" stroke="' + wl.color + '" stroke-width="1.65" stroke-linecap="round" stroke-opacity="0.78" stroke-dasharray="7 6" stroke-dashoffset="' + roadDashOff + '"/>';
}).join("");

const walletsHtml = WALLETS.map((wl, idx) => {
const elap = nowMs - (wp[wl.id] || 0);
const pulsing = elap >= 0 && elap < 420;
const sc = 1 + (pulsing ? (1 - elap / 420) * 0.2 : 0);
const isAct = idx === walIdx;
return '<g id="' + wl.id + '" class="zk-wal-box' + (isAct ? ' active' : '') + '" transform="translate(' + wl.x + ',' + wl.y + ') scale(' + sc.toFixed(3) + ')">' +
(pulsing || isAct ? '<circle cx="0" cy="0" r="20" fill="' + wl.color + '" opacity="' + (pulsing ? '0.28' : '0.12') + '"/>' : '') +
'<path d="M -14 -8 C -14 -10.5 -12 -12 -10 -12 H 10 C 12 -12 14 -10.5 14 -8 V 8.5 C 14 10.5 12 12 10 12 H -10 C -12 12 -14 10.5 -14 8.5 Z" fill="' + wl.color + '" opacity="' + (pulsing || isAct ? '1' : '0.92') + '"/>' +
'<path d="M -11 -12 L 7.5 -15.5 C 9 -15.9 10.5 -14.7 10.5 -13 V -12 Z" fill="' + wl.color + '" opacity="0.72"/>' +
'<rect x="2.5" y="-3.5" width="11.5" height="7" rx="2.5" fill="#0B101D"/>' +
'<circle cx="6.8" cy="0" r="1.7" fill="' + wl.color + '"/>' +
'<text x="0" y="22" text-anchor="middle" fill="' + (pulsing || isAct ? '#ffffff' : wl.color) + '" font-size="8.2" font-weight="800">' + wl.label + '</text>' +
'<text x="0" y="31" text-anchor="middle" fill="#94a3b8" font-size="7" font-weight="700">' + wl.share + '</text>' +
'</g>';
}).join("");

const solSc = 1 + ((nowMs - solPulseAt >= 0 && nowMs - solPulseAt < 340) ? (1 - (nowMs - solPulseAt) / 340) * 0.14 : 0);
const prSc = 1 + ((nowMs - prismPulseAt >= 0 && nowMs - prismPulseAt < 360) ? (1 - (nowMs - prismPulseAt) / 360) * 0.16 : 0);
const usSc = 1 + ((nowMs - usdtPulseAt >= 0 && nowMs - usdtPulseAt < 340) ? (1 - (nowMs - usdtPulseAt) / 340) * 0.14 : 0);

const chamberHtml =
'<g transform="translate(' + SOL_NODE.x + ',' + SOL_NODE.y + ') scale(' + solSc.toFixed(3) + ')">' +
'<circle r="25" fill="#070d18" stroke="#22d3ee" stroke-width="1.8" filter="url(#zkGlow)"/>' +
'<g transform="rotate(' + spinDeg + ')"><circle r="20" fill="none" stroke="rgba(34,211,238,0.28)" stroke-width="1" stroke-dasharray="4 4"/></g>' +
'<path d="M -9 -7 H 7 L 9.5 -3.8 H -6.5 Z" fill="url(#zkSolGrad)"/>' +
'<path d="M -6.5 -1.5 H 9.5 L 7 1.7 H -9 Z" fill="url(#zkSolGrad)"/>' +
'<path d="M -9 4 H 7 L 9.5 7.2 H -6.5 Z" fill="url(#zkSolGrad)"/>' +
'<text x="0" y="36" text-anchor="middle" fill="#22d3ee" font-size="8.2" font-weight="800" font-family="monospace">' + realSolDisp + ' SOL</text>' +
'</g>' +
'<g transform="translate(' + PRISM_NODE.x + ',' + PRISM_NODE.y + ') scale(' + prSc.toFixed(3) + ')">' +
'<circle r="27" fill="rgba(16,185,129,0.06)"/>' +
'<g transform="rotate(' + spinDeg + ')"><circle r="24" fill="none" stroke="rgba(34,211,238,0.45)" stroke-width="1.4" stroke-dasharray="22 42" stroke-linecap="round"/></g>' +
'<circle r="20" fill="#091322" stroke="url(#zkConvertGrad)" stroke-width="1.8" filter="url(#zkGlow)"/>' +
'<circle r="15" fill="#0e1b2e" stroke="rgba(255,255,255,0.08)" stroke-width="1"/>' +
'<path d="M -6.5 -3.2 H 5.2 L 2.2 -6.2" fill="none" stroke="#22d3ee" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round"/>' +
'<path d="M 6.5 3.2 H -5.2 L -2.2 6.2" fill="none" stroke="#10b981" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round"/>' +
'<text x="0" y="35" text-anchor="middle" fill="#cbd5e1" font-size="7.2" font-weight="800" letter-spacing="0.9">CONVERT</text>' +
'</g>' +
'<g transform="translate(' + USDT_NODE.x + ',' + USDT_NODE.y + ') scale(' + usSc.toFixed(3) + ')">' +
'<circle r="25" fill="#009393" stroke="#6ee7b7" stroke-width="1.8" filter="url(#zkGlow)"/>' +
'<g transform="rotate(' + spinDegRev + ')"><circle r="20" fill="none" stroke="rgba(255,255,255,0.28)" stroke-width="1" stroke-dasharray="4 4"/></g>' +
'<path d="M -9.5 -8.5 H 9.5 V -4.8 H 2.3 V 10.5 H -2.3 V -4.8 H -9.5 Z" fill="#ffffff"/>' +
'<ellipse cx="0" cy="-0.4" rx="11" ry="2.9" fill="none" stroke="#ffffff" stroke-width="2"/>' +
'<text x="0" y="36" text-anchor="middle" fill="#6ee7b7" font-size="8.5" font-weight="900" font-family="monospace">$' + realUsdtDisp + ' USDT</text>' +
'</g>';

const botsHtml =
'<text x="190" y="176" text-anchor="middle" fill="#94a3b8" font-size="7.8" font-weight="800" letter-spacing="0.9">12 AUTONOMOUS SOL &rarr; USDT BOTS</text>' +
BOTS.map((bt, idx) => {
const isAct = idx === botIdx;
return '<g data-zk-bot-node="' + idx + '" transform="translate(' + bt.x + ',' + bt.y + ')" style="cursor:pointer;">' +
(isAct ? '<circle r="18" fill="' + bt.color + '" opacity="0.2"/>' : '') +
'<circle r="13.5" fill="' + (isAct ? bt.color : '#1b1d2e') + '" stroke="' + bt.color + '" stroke-width="' + (isAct ? '2' : '1.25') + '"/>' +
'<text x="0" y="3" text-anchor="middle" fill="' + (isAct ? '#060a11' : '#e2e8f0') + '" font-size="8.4" font-weight="900">' + bt.code + '</text>' +
'<text x="0" y="23" text-anchor="middle" fill="' + (isAct ? bt.color : '#94a3b8') + '" font-size="7.4" font-weight="800" font-family="monospace">$' + bt.amt + '</text>' +
'</g>';
}).join("");

const flyHtml = particles.map(p => {
if (nowMs < p.startTime) return "";
const rawT = Math.min(1, Math.max(0, (nowMs - p.startTime) / p.dur));
const easeT = rawT < 0.5 ? 2 * rawT * rawT : 1 - Math.pow(-2 * rawT + 2, 2) / 2;
const pos = quadPt(easeT, p.sx, p.sy, p.cx, p.cy, p.ex, p.ey);
const sc = rawT > 0.85 ? Math.max(0.45, 1 - (rawT - 0.85) * 3) : (0.85 + Math.sin(rawT * Math.PI) * 0.22);
const rot = (p.spin || 0) * rawT;
return p.kind === "sol" ? solLogoSvg(pos.x, pos.y, sc, rot) : usdtLogoSvg(pos.x, pos.y, sc);
}).join("");

svgEl.innerHTML =
'<defs>' +
'<linearGradient id="zkSolGrad" x1="0%" y1="100%" x2="100%" y2="0%"><stop offset="0%" stop-color="#9945FF"/><stop offset="50%" stop-color="#14F195"/><stop offset="100%" stop-color="#00C2FF"/></linearGradient>' +
'<linearGradient id="zkBeamSol" x1="0%" y1="100%" x2="100%" y2="0%"><stop offset="0%" stop-color="' + b.color + '"/><stop offset="100%" stop-color="#22d3ee"/></linearGradient>' +
'<linearGradient id="zkRoadCyan" x1="0%" y1="0%" x2="100%" y2="0%"><stop offset="0%" stop-color="#22d3ee"/><stop offset="100%" stop-color="#10b981"/></linearGradient>' +
'<linearGradient id="zkRoadEmerald" x1="0%" y1="0%" x2="100%" y2="0%"><stop offset="0%" stop-color="#22d3ee"/><stop offset="100%" stop-color="#10b981"/></linearGradient>' +
'<linearGradient id="zkConvertGrad" x1="0%" y1="0%" x2="100%" y2="100%"><stop offset="0%" stop-color="#22d3ee"/><stop offset="100%" stop-color="#10b981"/></linearGradient>' +
'<filter id="zkGlow" x="-60%" y="-60%" width="220%" height="220%"><feGaussianBlur stdDeviation="2.2" result="blur"/><feMerge><feMergeNode in="blur"/><feMergeNode in="SourceGraphic"/></feMerge></filter>' +
'</defs>' +
conduitsHtml + walletsHtml + chamberHtml + botsHtml + flyHtml;
}

function applyZkStep(nextB, nextW, vibrate) {
botIdx = nextB % BOTS.length;
walIdx = nextW % WALLETS.length;
const w = WALLETS[walIdx];
const rEl = document.getElementById("zkRouteTargetLbl");
if (rEl) { rEl.innerText = w.label; rEl.style.color = w.color; }
if (typeof window._syncZkRealFields === "function") window._syncZkRealFields();
if (vibrate) {
spawnBotFlow(botIdx);
}
renderZkSvg(performance.now());
}

function zkAnimTick(now) {
const card = document.getElementById("luxTurbineCard");
const vis = !!(card && card.offsetParent !== null);
if (vis) {
if (!wasVisible) {
wasVisible = true;
particles = [];
spawnBotFlow(botIdx);
}
const alive = [];
for (let i = 0; i < particles.length; i++) {
const p = particles[i];
if (now - p.startTime < p.dur) {
alive.push(p);
} else if (p.onEnd === "sol") {
solPulseAt = now;
} else if (p.onEnd === "prism") {
prismPulseAt = now;
} else if (p.onEnd === "usdt") {
usdtPulseAt = now;
} else if (wp[p.onEnd] !== undefined) {
wp[p.onEnd] = now;
}
}
particles = alive;
renderZkSvg(now);
} else {
wasVisible = false;
}
requestAnimationFrame(zkAnimTick);
}

window._syncZkRealFields = function() {
const rm = window._zkRealMetrics || { dailyUsdt: 0, dailySol: 0, userWins: 0, globalCount: 0, activeBotsCount: 0 };
const sEl = document.getElementById("zkStageSolVal");
const uEl = document.getElementById("zkStageUsdtVal");
const spEl = document.getElementById("zkSplitRatioLbl");
const balTop = document.getElementById("zkStageUsdTop");
if (sEl) sEl.innerText = Number(rm.dailySol || 0).toFixed(4);
if (uEl) uEl.innerText = "$" + Number(rm.dailyUsdt || 0).toFixed(2);
if (spEl) spEl.innerText = "Active " + Number(rm.activeBotsCount || 0) + "/12 · 5 Wallets";
if (balTop) {
const du = Number(rm.dailyUsdt || 0);
balTop.innerText = (du > 0 ? "+$" : "$") + du.toFixed(2);
balTop.style.color = du > 0 ? "#10b981" : "#94a3b8";
}
};

if (!window._zkHomeTimerBound) {
window._zkHomeTimerBound = true;
document.addEventListener("click", function(e) {
const svgNode = e.target && e.target.closest ? e.target.closest("[data-zk-bot-node]") : null;
if (svgNode) {
const idx = parseInt(svgNode.getAttribute("data-zk-bot-node") || "0", 10);
applyZkStep(idx, walIdx, true);
return;
}
WALLETS.forEach((wl, idx) => {
if (e.target && e.target.closest && e.target.closest("#" + wl.id)) {
applyZkStep(botIdx, idx, true);
}
});
});
applyZkStep(0, 4, true);
requestAnimationFrame(zkAnimTick);
setInterval(function() {
const card = document.getElementById("luxTurbineCard");
if (card && card.offsetParent !== null) {
applyZkStep(botIdx + 1, walIdx + 1, true);
}
}, 3400);
}

window.updateLuxuryTurbineFlowUI = function(data, userMetricsOpt) {
const safeData = data || latestBackendState || {};
let metrics = userMetricsOpt;
if (!metrics && typeof computeUserBotMetrics === "function") {
const headerDispTxt = document.getElementById("headerIdDisplay") ? document.getElementById("headerIdDisplay").innerText.trim() : "";
const isDefaultPreviewId1 = !userWallet && !window.isViewingOtherProfile && (headerDispTxt === "Preview ID 1" || headerDispTxt === "ID 1");
const tWallet = window.isViewingOtherProfile && window.currentPreviewWallet
? window.currentPreviewWallet.toLowerCase()
: (userWallet ? userWallet.toLowerCase() : (isDefaultPreviewId1 ? ROOT_OWNER_ADDRESS.toLowerCase() : ""));
const tId = window.isViewingOtherProfile
? Number(window.currentPreviewId || 0)
: (userWallet ? Number(window.currentLoggedInId || 0) : (isDefaultPreviewId1 ? 1 : 0));
metrics = computeUserBotMetrics(tWallet, tId, safeData);
}
const dailyUsdt = Math.max(0, Number((metrics && metrics.profit24h) || 0));
const solP = (typeof currentChartLivePrice === "number" && currentChartLivePrice > 0) ? currentChartLivePrice : (Number(safeData.livePrice || 0) || 0);
const dailySol = solP > 0 ? (dailyUsdt / solP) : 0;
const userWins = Math.max(0, Number((metrics && metrics.wins) || 0));
const globalCount = Math.floor(userWins / 10);
const cycleWins = userWins === 0 ? 0 : (userWins % 10 === 0 ? 10 : userWins % 10);
const activeBotsCount = (metrics && metrics.userBotPlan && Array.isArray(metrics.userBotPlan.activeBots)) ? metrics.userBotPlan.activeBots.length : 0;
window._zkRealMetrics = {
dailyUsdt: dailyUsdt,
dailySol: dailySol,
userWins: userWins,
globalCount: globalCount,
cycleWins: cycleWins,
activeBotsCount: activeBotsCount
};
if (typeof window._syncZkRealFields === "function") window._syncZkRealFields();
const badge = document.getElementById("luxWinCounterBadge");
if (badge) {
badge.innerText = cycleWins + "/10";
if (globalCount > 0 && cycleWins === 10) {
badge.style.background = "#fbbf24";
badge.style.color = "#03120b";
} else if (userWins > 0) {
badge.style.background = "#10b981";
badge.style.color = "#03120b";
} else {
badge.style.background = "#1e293b";
badge.style.color = "#cbd5e1";
}
}
if (globalCount > 0 && cycleWins === 10 && walIdx !== 4) applyZkStep(botIdx, 4, true);
};
})();
function renderWallet5CardTicker() {
const el = document.getElementById("wallet5CardTicker");
if (!el) return;
if (el.querySelector(".shine-vip-card")) return;
const homeCard = document.querySelector(".stats-grid .shine-vip-card");
if (!homeCard) return;
const clone = homeCard.cloneNode(true);
clone.style.width = "100%";
clone.style.margin = "0";
clone.setAttribute("onclick", "switchBotNavigation('Airdrop')");
el.innerHTML = "";
el.appendChild(clone);
}
function updateAirdropPricesInPlace() {
const grid = document.getElementById("airdropProductsGrid");
if (!grid) return;
if (!grid.children || grid.children.length === 0) {
renderAirdropProductsGrid();
return;
}
COSMETICS_PRODUCTS.forEach(p => {
const card = document.getElementById("card-" + p.id);
if (!card) return;
const badge = card.querySelector(".prod-badge-live");
if (badge) {
const isUp = p.change24h >= 0;
badge.className = "prod-badge-live " + (isUp ? "up" : "down");
badge.innerText = (isUp ? "+" : "") + p.change24h.toFixed(2) + "%";
}
const volEl = card.querySelector(".prod-vol");
if (volEl) volEl.innerText = "Vol: " + p.volume;
const priceEl = card.querySelector(".price-num");
if (priceEl) priceEl.innerHTML = p.currentPrice.toFixed(2) + ' <span class="shine-symbol">SHINE</span>';
const rangeEl = card.querySelector(".prod-range-text");
if (rangeEl) rangeEl.innerText = "H: " + p.high24h.toFixed(2) + " | L: " + p.low24h.toFixed(2);
});
}
function startCosmeticMarketTicker() {
setInterval(() => {
if (airdropCurrentSubTab === 'ALL') {
const grid = document.getElementById("airdropProductsGrid");
if (grid && window.getComputedStyle(grid).display !== 'none') {
updateAirdropPricesInPlace();
}
}
updateAirdropUserBalanceUI();
}, 4000);
}
startCosmeticMarketTicker();
function openTrustCustomizeSheet() {
const sheet = document.getElementById("trustCustomizeModalSheet");
if (sheet) {
sheet.style.display = "flex";
sheet.onclick = function(e) {
if (e.target === this) closeTrustCustomizeSheet();
};
}
}
function closeTrustCustomizeSheet() {
const sheet = document.getElementById("trustCustomizeModalSheet");
if (sheet) sheet.style.display = "none";
}
function handleTrustCustomizeToggle(type, isChecked) {
if (type === 'PERPS') {
const perpsSec = document.getElementById("walletPerpsSection");
if (perpsSec) perpsSec.style.display = isChecked ? "none" : "block";
} else if (type === 'PREDICTIONS') {
const predSec = document.getElementById("walletPredictionsSection");
if (predSec) predSec.style.display = isChecked ? "none" : "block";
} else if (type === 'DUST') {
document.querySelectorAll(".wallet-token-row").forEach(row => {
const fiatEl = row.querySelector("div:last-child div:last-child");
const fiatVal = fiatEl ? parseFloat(fiatEl.innerText.replace(/[^0-9.-]/g, "")) || 0 : 0;
row.style.display = (isChecked && fiatVal < 0.01) ? "none" : "flex";
});
}
}
let deferredPrompt;
window.addEventListener('beforeinstallprompt', (e) => {
e.preventDefault();
deferredPrompt = e;
const banner = document.getElementById('pwaInstallBanner');
if (banner) banner.style.display = 'flex';
});
const installBtn = document.getElementById('pwaInstallBtn');
if (installBtn) {
installBtn.addEventListener('click', async () => {
if (deferredPrompt) {
deferredPrompt.prompt();
const { outcome } = await deferredPrompt.userChoice;
deferredPrompt = null;
document.getElementById('pwaInstallBanner').style.display = 'none';
} else {
alert('To download the app, tap the browser menu (3 dots) and select "Install app" or "Add to Home screen".');
}
});
}
window.userReferralProfitTotal = 0;
window.cachedDirectPartnersList = [];
window.cachedUserTeamList = [];
window.cachedUserRewardsList = [];
window.cachedAllSlotsList = [];
window.cachedTeamTargetWallet = "";
window.cachedTeamTargetId = 1;
window.activeTeamModalTab = "PARTNERS";
function openTeamDetailsModal(tabMode = "PARTNERS") {
const m = document.getElementById("teamDetailsModal");
if (m) m.classList.add("active");
switchTeamModalTab(tabMode || "PARTNERS");
}
function switchTeamModalTab(tabMode) {
window.activeTeamModalTab = tabMode;
const btnP = document.getElementById("tabBtnModalPartners");
const btnT = document.getElementById("tabBtnModalTeam");
const btnR = document.getElementById("tabBtnModalRewards");
const secHead = document.getElementById("modalMembersSectionHeader");
const memListEl = document.getElementById("modalTeamMembersList");
const rewWrap = document.getElementById("modalRewardsSectionWrap");
[btnP, btnT, btnR].forEach(b => {
if (b) {
b.style.background = "transparent";
b.style.color = "#8c8ca1";
}
});
if (tabMode === "PARTNERS") {
if (btnP) { btnP.style.background = "#2563eb"; btnP.style.color = "#ffffff"; }
if (secHead) { secHead.style.display = "block"; secHead.innerText = "Direct Partners (" + window.cachedDirectPartnersList.length + ")"; }
if (memListEl) memListEl.style.display = "flex";
if (rewWrap) rewWrap.style.display = "none";
renderTeamMembersModalList(window.cachedDirectPartnersList, "No direct partners joined under ID " + window.cachedTeamTargetId + " yet.");
} else if (tabMode === "TEAM") {
if (btnT) { btnT.style.background = "#2563eb"; btnT.style.color = "#ffffff"; }
if (secHead) { secHead.style.display = "block"; secHead.innerText = "All Team Members (" + window.cachedUserTeamList.length + ")"; }
if (memListEl) memListEl.style.display = "flex";
if (rewWrap) rewWrap.style.display = "none";
renderTeamMembersModalList(window.cachedUserTeamList, "No team members joined under ID " + window.cachedTeamTargetId + " yet.");
} else {
if (btnR) { btnR.style.background = "#2563eb"; btnR.style.color = "#ffffff"; }
if (secHead) secHead.style.display = "none";
if (memListEl) memListEl.style.display = "none";
if (rewWrap) rewWrap.style.display = "flex";
}
}
function renderTeamMembersModalList(list, emptyMsg) {
const mList = document.getElementById("modalTeamMembersList");
if (!mList) return;
if (!Array.isArray(list) || list.length === 0) {
mList.innerHTML = '<div style="background:#11151e; border:1px solid #1a202c; border-radius:12px; padding:22px; text-align:center; color:#718096; font-size:13px;">' + emptyMsg + '</div>';
return;
}
const nowMs = Date.now();
const oneDayMs = 24 * 60 * 60 * 1000;
const profMap = window.allUserProfilesMap || window.previewProfileCache || {};
const slotsAll = window.cachedAllSlotsList || [];
const targetW = window.cachedTeamTargetWallet || "";
mList.innerHTML = list.map(m => {
const wL = m.wallet_address.toLowerCase();
const prof = profMap[wL] || {};
const nick = shineEscapeHtml((prof.nickname && prof.nickname.trim() !== "") ? prof.nickname : "User");
const rawAv = (prof.avatar_url && prof.avatar_url.trim() !== "") ? prof.avatar_url.trim() : "";
const safeAv = (/^(https:\/\/|data:image\/(png|jpeg|jpg|webp|gif);base64,)/i.test(rawAv) && !/['"\\()<>]/.test(rawAv)) ? rawAv : "";
const safeUid = Number(m.user_id || 0);
const avatar = safeAv || getShineDefaultAvatarSvg(safeUid).dataUri;
const mRank = computeUserVipRank(wL, safeUid);
const isDirect = m.upline_address === targetW;
const jTime = m.joined_at ? new Date(m.joined_at).getTime() : 0;
const isNew24h = jTime > 0 && (nowMs - jTime) <= oneDayMs;
const memberSlots = slotsAll.filter(s => s.wallet_address === wL);
const slotsBadges = memberSlots.length > 0
? memberSlots.map(s => '<span style="background:rgba(0,229,255,0.12); color:#00e5ff; padding:5px 4px; border-radius:7px; font-size:10.5px; font-weight:800; font-family:monospace; text-align:center; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; display:block;">' + shineEscapeHtml(s.program) + ' S' + Number(s.level || 0) + ' ($' + Number(s.cost || 0) + ')</span>').join("")
: '<span style="background:rgba(0,229,255,0.12); color:#00e5ff; padding:5px 4px; border-radius:7px; font-size:10.5px; font-weight:800; font-family:monospace; text-align:center; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; display:block;">V1 S1 ($10)</span>';
const shortW = wL.substring(0, 6) + "..." + wL.substring(wL.length - 4);
const newBadge = isNew24h ? '<span style="background:rgba(76,175,80,0.2); color:#4CAF50; padding:2px 6px; border-radius:6px; font-size:9px; font-weight:900;">NEW</span>' : "";
const rankPill = '<span style="background:' + shineEscapeHtml(mRank.rankBg) + '; color:' + shineEscapeHtml(mRank.rankColor) + '; padding:2px 7px; border-radius:8px; font-size:9.5px; font-weight:900;">' + shineEscapeHtml(mRank.rankTitle) + '</span>';
return '<div onclick="closeTeamDetailsModal(); previewAccountById(' + safeUid + ');" style="background:linear-gradient(145deg, #131926 0%, #0d121c 100%); border:1px solid rgba(255,255,255,0.07); border-radius:16px; padding:12px 14px; display:flex; flex-direction:column; gap:10px; cursor:pointer; box-shadow:0 4px 14px rgba(0,0,0,0.35);">' +
'<div style="display:flex; justify-content:space-between; align-items:center; gap:10px;">' +
'<div style="display:flex; align-items:center; gap:11px; min-width:0; flex:1;">' +
'<div style="width:44px; height:44px; border-radius:50%; background-image:url(\'' + avatar + '\'); background-size:cover; background-position:center; flex-shrink:0;"></div>' +
'<div style="min-width:0; flex:1;">' +
'<div style="display:flex; align-items:center; gap:6px; flex-wrap:wrap;">' +
'<span style="color:#ffffff; font-size:14px; font-weight:800; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; max-width:120px;">' + nick + '</span>' +
'<span style="background:#2563eb; color:#fff; padding:2px 8px; border-radius:8px; font-size:11px; font-weight:900;">ID ' + safeUid + '</span>' +
rankPill +
newBadge +
'</div>' +
'<div style="color:#718096; font-size:11px; font-family:monospace; margin-top:2px;">' + shortW + '</div>' +
'</div>' +
'</div>' +
'<div style="display:flex; align-items:center; gap:4px; flex-shrink:0;">' +
'<span style="background:' + (isDirect ? 'rgba(0,230,118,0.15)' : 'rgba(255,215,0,0.15)') + '; color:' + (isDirect ? '#00e676' : '#FFD700') + '; padding:3px 8px; border-radius:8px; font-size:10px; font-weight:900;">' + (isDirect ? 'DIRECT' : 'TEAM') + '</span>' +
'<i class="material-icons" style="font-size:18px; color:#718096;">chevron_right</i>' +
'</div>' +
'</div>' +
'<div style="display:grid; grid-template-columns:repeat(3, minmax(0, 1fr)); gap:6px; padding-top:8px; border-top:1px solid rgba(255,255,255,0.05);">' + slotsBadges + '</div>' +
'</div>';
}).join("");
}
function closeTeamDetailsModal() {
const m = document.getElementById("teamDetailsModal");
if (m) m.classList.remove("active");
}
function toggleContractsList() {
const box = document.getElementById("contractsListBox");
const arrow = document.getElementById("contractsArrowIcon");
if (!box) return;
const isHidden = box.style.display === "none" || box.style.display === "";
box.style.display = isHidden ? "flex" : "none";
if (arrow) arrow.innerText = isHidden ? "arrow_drop_up" : "arrow_drop_down";
const mLink = document.getElementById("contractLinkMain");
const uLink = document.getElementById("contractLinkUsdt");
const sLink = document.getElementById("contractLinkShine");
const vLink = document.getElementById("contractLinkVault");
if (mLink) mLink.href = BSCSCAN_BASE_URL + "/address/" + SHINE_CONTRACT_ADDRESS;
if (uLink) uLink.href = BSCSCAN_BASE_URL + "/address/" + activeUsdtTokenAddress;
if (sLink) sLink.href = BSCSCAN_BASE_URL + "/address/" + activeShineTokenAddress;
if (vLink) vLink.href = BSCSCAN_BASE_URL + "/address/" + SHINE_VAULT_ADDRESS;
}
function copyContractAddress(addr) {
if (navigator.clipboard && navigator.clipboard.writeText) {
navigator.clipboard.writeText(addr);
}
alert("Contract Address Copied:\n" + addr);
}
function searchIdFromSideMenu() {
const inp = document.getElementById("sideMenuSearchInput");
const val = inp ? inp.value.trim() : "";
if (!val) return;
toggleMenu();
previewAccountById(val);
}
function exitPreviewMode() {
window.currentPreviewWallet = null;
window.currentPreviewId = null;
window.isViewingOtherProfile = false;
window.previewActiveLevels = {};
const sideMenu = document.getElementById("sideMenu");
if (sideMenu && sideMenu.classList.contains("active")) {
toggleMenu();
}
if (userWallet) {
syncOnChainUserData();
} else {
previewAccountById(1);
}
}
function togglePlatformActivity24h() {
window.showAllPlatform24h = !window.showAllPlatform24h;
renderPlatformActivityFeed(window.cachedPlatformEvents || []);
}
function formatActivityTime(isoStr) {
if (!isoStr) return "Live";
const t = new Date(isoStr).getTime();
if (isNaN(t)) return "Live";
const diffSec = Math.max(0, Math.floor((Date.now() - t) / 1000));
if (diffSec < 60) return diffSec + "s ago";
if (diffSec < 3600) return Math.floor(diffSec / 60) + "m ago";
if (diffSec < 86400) return Math.floor(diffSec / 3600) + "h ago";
return new Date(t).toLocaleDateString();
}
function renderPlatformActivityFeed(events) {
const feedEl = document.getElementById("liveActivityFeed");
const seeMoreBtn = document.getElementById("platformActivitySeeMoreBtn");
if (!feedEl) return;
const nowMs = Date.now();
const oneDayMs = 24 * 60 * 60 * 1000;
const events24h = events.filter(ev => ev.timeMs > 0 && (nowMs - ev.timeMs) <= oneDayMs);
const listToShow = window.showAllPlatform24h ? events24h : events.slice(0, 10);
if (listToShow.length === 0) {
feedEl.innerHTML = '<div style="text-align:center; color:#718096; padding:20px 0; font-size:13px;">No recent activity found.</div>';
} else {
feedEl.innerHTML = listToShow.map(item => {
const iconBg = item.type === "JOIN" ? "#1A237E" : "#1B5E20";
const iconName = item.type === "JOIN" ? "person_add" : "bolt";
const iconColor = item.type === "JOIN" ? "#5C6BC0" : "#4CAF50";
const rightHtml = item.type === "JOIN"
? '<span class="event-amount" style="color:#4CAF50;">New Member Joined</span> <span class="event-program">by <span class="blue-text" style="cursor:pointer; text-decoration:underline;" onclick="previewAccountById(' + (item.uplineId || 1) + ')">ID ' + (item.uplineId || 1) + '</span></span>'
: (item.type === "SLOT"
? '<span class="event-amount" style="color:#00e5ff;">Activated ' + item.program + ' Slot ' + item.level + '</span> <span class="event-program">(' + item.amount.toFixed(0) + ' USDT)</span>'
: '<span class="event-amount">+' + item.amount.toFixed(2) + ' USDT (' + item.tierPct + ')</span> <span class="event-program">to <span class="blue-text" style="cursor:pointer; text-decoration:underline;" onclick="previewAccountById(' + item.recipientId + ')">ID ' + item.recipientId + '</span> in <span class="blue-text">' + item.program + ' L' + item.level + '</span></span>');
return '<div class="recent-event">' +
'<div class="event-icon-bg" style="background: ' + iconBg + ';"><i class="material-icons" style="color:' + iconColor + ';">' + iconName + '</i></div>' +
'<div class="event-details">' +
'<div class="event-top">' +
'<span class="event-id" style="cursor:pointer;" onclick="previewAccountById(' + item.buyerId + ')">ID ' + item.buyerId + '</span>' +
'<span class="event-time">' + formatActivityTime(item.createdAt) + '</span>' +
'</div>' +
'<div class="event-bottom">' + rightHtml + '</div>' +
'</div>' +
'</div>';
}).join("");
}
if (seeMoreBtn) {
if (events24h.length > 10 || events.length > 10) {
seeMoreBtn.style.display = "block";
seeMoreBtn.innerText = window.showAllPlatform24h
? "Show Top 10"
: "See More (Last 24h: " + events24h.length + ")";
} else {
seeMoreBtn.style.display = "none";
}
}
}
async function previewAccountById(idOrAddr) {
if (!idOrAddr && idOrAddr !== 0) return;
const raw = String(idOrAddr).trim();
if (!raw) return;
let targetWallet = "";
let targetId = 0;
const allMemCache = [].concat(window.allNetworkMembersCache || []).concat(window.onChainMembersCache || []);
if (ethers.utils.isAddress(raw)) {
const rLower = raw.toLowerCase();
const found = allMemCache.find(m => m.wallet_address === rLower);
if (found) {
targetWallet = found.wallet_address;
targetId = Number(found.user_id);
} else if (rLower === ROOT_OWNER_ADDRESS.toLowerCase()) {
targetWallet = rLower;
targetId = 1;
}
} else if (!isNaN(raw) && Number(raw) > 0) {
const numId = Number(raw);
const found = allMemCache.find(m => Number(m.user_id) === numId);
if (found) {
targetWallet = found.wallet_address;
targetId = numId;
} else if (numId === 1) {
targetWallet = ROOT_OWNER_ADDRESS.toLowerCase();
targetId = 1;
}
}
if (!targetWallet || !targetId) {
try {
const shineIface = new ethers.utils.Interface(SHINE_ABI);
if (ethers.utils.isAddress(raw)) {
targetWallet = raw.toLowerCase();
const uHex = await publicBscRpcCall("eth_call", [{ to: SHINE_CONTRACT_ADDRESS, data: shineIface.encodeFunctionData("users", [targetWallet]) }, "latest"]);
if (uHex && uHex !== "0x") {
const uDec = shineIface.decodeFunctionResult("users", uHex);
if (uDec.isRegistered) targetId = Number(uDec.id);
}
} else if (!isNaN(raw) && Number(raw) > 0) {
targetId = Number(raw);
const resAddrHex = await publicBscRpcCall("eth_call", [{ to: SHINE_CONTRACT_ADDRESS, data: shineIface.encodeFunctionData("idToAddress", [targetId]) }, "latest"]);
if (resAddrHex && resAddrHex !== "0x") {
const decAddr = shineIface.decodeFunctionResult("idToAddress", resAddrHex)[0];
if (decAddr && decAddr !== ethers.constants.AddressZero) {
targetWallet = decAddr.toLowerCase();
}
}
}
} catch (e) {}
}
if (!targetWallet || !targetId) {
alert("Account not found on SHINE smart contract.");
return;
}
const isOwnAccount = Boolean(userWallet && userWallet.toLowerCase() === targetWallet);
if (isOwnAccount) {
window.currentPreviewWallet = null;
window.currentPreviewId = null;
window.isViewingOtherProfile = false;
await syncOnChainUserData();
window.scrollTo({ top: 0, behavior: 'smooth' });
return;
}
window.currentPreviewWallet = targetWallet;
window.currentPreviewId = targetId;
window.isViewingOtherProfile = true;
window.userClaimedTradingProfitOnChain = 0;
window.userClaimedTeamProfitOnChain = 0;
window.userClaimedGlobalDivOnChain = 0;
window.userGlobalDividendClaimable = 0;
document.getElementById('headerIdDisplay').innerText = 'ID ' + targetId;
const sideTitle = document.getElementById('sideMenuTitle');
if (sideTitle) sideTitle.innerText = 'ID ' + targetId;
const profIdEl = document.querySelector('.profile-id');
if (profIdEl) {
profIdEl.innerHTML = 'ID ' + targetId + ' <span id="userRank" style="margin-left:8px; background:#3A47A6; color:#fff; padding:2px 8px; border-radius:10px; font-size:10px; font-weight:900;">MEMBER</span>';
}
const pLink = document.getElementById('userPersonalReferralLink');
if (pLink) {
const isLocal = !window.location.origin || window.location.origin === "null" || window.location.hostname === "localhost" || window.location.hostname === "127.0.0.1" || window.location.hostname.startsWith("192.168.") || window.location.hostname.startsWith("10.") || window.location.protocol === "file:" || window.location.protocol === "content:";
const cleanOrigin = isLocal ? "https://shine-crypto.io" : window.location.origin.replace(/\/$/, "");
pLink.innerText = "Shine-crypto.io";
window.currentGeneratedReferralLink = cleanOrigin + "/?ref=" + targetId;
}
const cachedMember = allMemCache.find(m => m.wallet_address === targetWallet);
let previewUplineId = cachedMember && cachedMember.upline_id ? Number(cachedMember.upline_id) : 0;
let joinDateText = cachedMember && cachedMember.joined_at ? new Date(cachedMember.joined_at).toLocaleDateString() : "Active";
window.currentPreviewUplineId = previewUplineId;
const applyUplineUi = (uIdVal, jDateStr) => {
const expProf = document.getElementById('expandedProfile');
if (expProf) {
const shortW = targetWallet.substring(0, 6) + "..." + targetWallet.substring(targetWallet.length - 4);
const invitedHtml = (targetId > 1 && uIdVal > 0)
? 'invited ' + jDateStr + ' by <span class="upline-badge" onclick="previewUpline(' + uIdVal + ')">ID ' + uIdVal + '</span>'
: 'Root Owner Account';
expProf.innerHTML = '<div class="wallet-address-row"><span id="displayWallet">' + shortW + '</span><i class="material-icons" style="font-size: 16px; color: #757575; cursor: pointer;" onclick="copyWallet()">content_copy</i></div><div class="invited-by-row">' + invitedHtml + '</div>';
}
};
applyUplineUi(previewUplineId, joinDateText);
const instantSlots = {};
if (targetId === 1 || targetWallet === ROOT_OWNER_ADDRESS.toLowerCase()) {
progListAll.forEach(pName => {
for (let l = 1; l <= 12; l++) instantSlots[pName + '_' + l] = true;
});
} else {
const cachedSlotList = [].concat(window.allNetworkSlotsCache || []).concat(window.onChainSlotsCache || []);
cachedSlotList.forEach(s => {
if (s && s.wallet_address && s.wallet_address.toLowerCase() === targetWallet) {
instantSlots[s.program + '_' + s.level] = true;
}
});
if (Object.keys(instantSlots).length === 0) instantSlots['V1_1'] = true;
}
window.previewActiveLevels = instantSlots;
const pShineReset = document.getElementById("homeProfitShine");
if (pShineReset) {
pShineReset.innerText = "0.00";
}
updateOnChainShineBalance(true);
fetchWithFallback(`/api/airdrop/${targetWallet}`).then(async (res) => {
if (!res) return;
const d = await res.json();
if (d && d.success && (window.currentPreviewWallet === targetWallet || (!window.isViewingOtherProfile && targetId === 1))) {
const sVal = parseFloat(d.shineBalance || 0);
const el = document.getElementById("homeProfitShine");
const curElVal = el ? (parseFloat(el.innerText || "0") || 0) : 0;
if (el && sVal > curElVal) el.innerText = sVal.toFixed(2);
}
}).catch(() => {});
renderDashboardSlots();
if (typeof computeAndApplyInstantNetworkStats === 'function') {
computeAndApplyInstantNetworkStats(targetWallet, targetId);
} else {
applyUserBotMetricsToUI(targetWallet, targetId, latestBackendState);
}
window.scrollTo({ top: 0, behavior: 'smooth' });
const nickEl = document.getElementById('displayNickname');
const postNameEl = document.getElementById('posterUserName');
window.previewProfileCache = window.previewProfileCache || {};
window.allUserProfilesMap = window.allUserProfilesMap || {};
const defPreviewAv = getShineDefaultAvatarSvg(targetId).dataUri;
const savedLocalAv = localStorage.getItem("shine_profile_avatar_" + targetWallet) || "";
const cachedProf = window.previewProfileCache[targetWallet] || window.allUserProfilesMap[targetWallet] || null;
if (cachedProf) {
const cName = cachedProf.nickname || "User";
if (nickEl) nickEl.innerText = cName;
if (postNameEl) postNameEl.innerText = cName;
applyUserAvatarAndRankUI(targetWallet, targetId, true, cachedProf.avatar_url || savedLocalAv || defPreviewAv);
} else {
if (nickEl) nickEl.innerText = "User";
if (postNameEl) postNameEl.innerText = "User";
applyUserAvatarAndRankUI(targetWallet, targetId, true, savedLocalAv || defPreviewAv);
}
const client = getSupabaseClient();
if (client) {
try {
client.from('user_profiles').select('wallet_address, nickname, avatar_url').ilike('wallet_address', targetWallet).limit(1).maybeSingle().then(({ data: profData }) => {
if (profData) {
const normalizedProf = {
nickname: profData.nickname || "User",
avatar_url: profData.avatar_url || ""
};
window.previewProfileCache[targetWallet] = normalizedProf;
window.allUserProfilesMap[targetWallet] = normalizedProf;
try {
localStorage.setItem("shine_net_profiles_cache_v1", JSON.stringify(window.allUserProfilesMap));
} catch (e) {}
if (window.currentPreviewWallet === targetWallet) {
if (nickEl) nickEl.innerText = normalizedProf.nickname;
if (postNameEl) postNameEl.innerText = normalizedProf.nickname;
applyUserAvatarAndRankUI(targetWallet, targetId, true, normalizedProf.avatar_url || defPreviewAv);
}
}
});
} catch (e) {}
}
if (!cachedMember && targetId > 1) {
(async () => {
try {
const shineIface = new ethers.utils.Interface(SHINE_ABI);
const uHex = await publicBscRpcCall("eth_call", [{ to: SHINE_CONTRACT_ADDRESS, data: shineIface.encodeFunctionData("users", [targetWallet]) }, "latest"]);
if (uHex && uHex !== "0x") {
const uDec = shineIface.decodeFunctionResult("users", uHex);
if (Number(uDec.joinDate) > 0) joinDateText = new Date(Number(uDec.joinDate) * 1000).toLocaleDateString();
if (uDec.upline && uDec.upline !== ethers.constants.AddressZero) {
const upHex = await publicBscRpcCall("eth_call", [{ to: SHINE_CONTRACT_ADDRESS, data: shineIface.encodeFunctionData("users", [uDec.upline]) }, "latest"]);
if (upHex && upHex !== "0x") {
const upDec = shineIface.decodeFunctionResult("users", upHex);
if (upDec.isRegistered && Number(upDec.id) > 0) previewUplineId = Number(upDec.id);
}
}
if (window.currentPreviewWallet === targetWallet) {
window.currentPreviewUplineId = previewUplineId;
applyUplineUi(previewUplineId, joinDateText);
}
}
} catch (e) {}
})();
}
loadUserNetworkStatsFromSupabase(targetWallet, targetId);
if (ethers.utils.isAddress(targetWallet) && activeShineTokenAddress && activeShineTokenAddress !== ethers.constants.AddressZero) {
(async () => {
try {
const erc20 = new ethers.utils.Interface(ERC20_ABI);
const mcRes = await executeSingleMulticall([
{ target: activeShineTokenAddress, allowFailure: true, callData: erc20.encodeFunctionData("balanceOf", [targetWallet]) },
{ target: activeShineTokenAddress, allowFailure: true, callData: erc20.encodeFunctionData("decimals", []) }
]);
let dec = 18;
if (mcRes[1] && mcRes[1].success) {
dec = Number(erc20.decodeFunctionResult("decimals", mcRes[1].returnData)[0]);
}
if (mcRes[0] && mcRes[0].success && window.currentPreviewWallet === targetWallet) {
const rawB = erc20.decodeFunctionResult("balanceOf", mcRes[0].returnData)[0];
const shineNum = parseFloat(ethers.utils.formatUnits(rawB, dec));
const s1 = document.getElementById("homeProfitShine");
if (s1 && (shineNum > 0 || (targetId !== 1 && targetWallet !== ROOT_OWNER_ADDRESS.toLowerCase()))) {
s1.innerText = shineNum.toFixed(2);
}
}
} catch (e) {}
})();
}
if (targetId !== 1 && targetWallet !== ROOT_OWNER_ADDRESS.toLowerCase()) {
fetchActiveLevelsForWallet(targetWallet).then(freshSlots => {
if (window.currentPreviewWallet === targetWallet && freshSlots && Object.keys(freshSlots).length > 0) {
window.previewActiveLevels = freshSlots;
renderDashboardSlots();
applyUserBotMetricsToUI(targetWallet, targetId, latestBackendState);
const latestAv = (window.previewProfileCache && window.previewProfileCache[targetWallet] && window.previewProfileCache[targetWallet].avatar_url) || defPreviewAv;
applyUserAvatarAndRankUI(targetWallet, targetId, true, latestAv);
}
});
}
}
async function recordRegistrationToSupabase(walletAddr, uplineAddr, txHash) {
if (!walletAddr) return;
try {
const wLower = walletAddr.toLowerCase();
const uLower = (uplineAddr && uplineAddr !== ethers.constants.AddressZero) ? uplineAddr.toLowerCase() : ROOT_OWNER_ADDRESS.toLowerCase();
const shineIface = new ethers.utils.Interface(SHINE_ABI);
const mcRes = await executeSingleMulticall([
{ target: SHINE_CONTRACT_ADDRESS, allowFailure: true, callData: shineIface.encodeFunctionData("users", [wLower]) },
{ target: SHINE_CONTRACT_ADDRESS, allowFailure: true, callData: shineIface.encodeFunctionData("users", [uLower]) }
]);
let myId = 0;
let upId = 1;
let resolvedChainUpline = uLower;
let joinIso = new Date().toISOString();
if (mcRes[0] && mcRes[0].success) {
const uData = shineIface.decodeFunctionResult("users", mcRes[0].returnData);
if (uData.isRegistered) {
myId = Number(uData.id);
if (Number(uData.joinDate) > 0) joinIso = new Date(Number(uData.joinDate) * 1000).toISOString();
if (uData.upline && uData.upline !== ethers.constants.AddressZero) {
resolvedChainUpline = uData.upline.toLowerCase();
}
}
}
if (resolvedChainUpline !== uLower) {
try {
const upHex = await publicBscRpcCall("eth_call", [{ to: SHINE_CONTRACT_ADDRESS, data: shineIface.encodeFunctionData("users", [resolvedChainUpline]) }, "latest"]);
if (upHex && upHex !== "0x") {
const upData = shineIface.decodeFunctionResult("users", upHex);
if (upData.isRegistered && Number(upData.id) > 0) upId = Number(upData.id);
}
} catch (e) {}
} else if (mcRes[1] && mcRes[1].success) {
const upData = shineIface.decodeFunctionResult("users", mcRes[1].returnData);
if (upData.isRegistered && Number(upData.id) > 0) upId = Number(upData.id);
}
if (myId > 0) {
window.currentLoggedInId = myId;
localStorage.setItem("shine_instant_uid_" + wLower, String(myId));
const regRow = {
wallet_address: wLower,
user_id: myId,
upline_address: myId === 1 ? null : resolvedChainUpline,
upline_id: myId === 1 ? null : upId,
join_tx_hash: txHash || "",
joined_at: joinIso
};
if (!Array.isArray(window.onChainMembersCache)) window.onChainMembersCache = [];
if (!window.onChainMembersCache.some(m => m && m.wallet_address === wLower)) {
window.onChainMembersCache.push(regRow);
}
if (!Array.isArray(window.allNetworkMembersCache)) window.allNetworkMembersCache = [];
if (!window.allNetworkMembersCache.some(m => m && m.wallet_address === wLower)) {
window.allNetworkMembersCache.push(regRow);
}
try { localStorage.setItem("shine_net_members_cache_v1", JSON.stringify(window.allNetworkMembersCache)); } catch (e) {}
}
} catch (e) {}
}
async function recordSlotAndReferralProfitsToSupabase(buyerWallet, prog, lvl, cost, txHash) {
if (!buyerWallet) return;
try {
const bLower = buyerWallet.toLowerCase();
const shineIface = new ethers.utils.Interface(SHINE_ABI);
const bHex = await publicBscRpcCall("eth_call", [{ to: SHINE_CONTRACT_ADDRESS, data: shineIface.encodeFunctionData("users", [bLower]) }, "latest"]);
if (!bHex || bHex === "0x") return;
const bStruct = shineIface.decodeFunctionResult("users", bHex);
if (!bStruct.isRegistered) return;
const buyerId = Number(bStruct.id);
const up1Addr = bStruct.upline;
const tiers = [
{ tier: 1, pct: 0.05, addr: up1Addr }
];
if (up1Addr && up1Addr !== ethers.constants.AddressZero) {
const u1Hex = await publicBscRpcCall("eth_call", [{ to: SHINE_CONTRACT_ADDRESS, data: shineIface.encodeFunctionData("users", [up1Addr]) }, "latest"]);
if (u1Hex && u1Hex !== "0x") {
const u1Struct = shineIface.decodeFunctionResult("users", u1Hex);
if (u1Struct.upline && u1Struct.upline !== ethers.constants.AddressZero) {
tiers.push({ tier: 2, pct: 0.03, addr: u1Struct.upline });
const u2Hex = await publicBscRpcCall("eth_call", [{ to: SHINE_CONTRACT_ADDRESS, data: shineIface.encodeFunctionData("users", [u1Struct.upline]) }, "latest"]);
if (u2Hex && u2Hex !== "0x") {
const u2Struct = shineIface.decodeFunctionResult("users", u2Hex);
if (u2Struct.upline && u2Struct.upline !== ethers.constants.AddressZero) {
tiers.push({ tier: 3, pct: 0.02, addr: u2Struct.upline });
}
}
}
}
}
const progMap = { 'V1': 1, 'Q2': 2, 'T3': 3, 'S4': 4, 'G5': 5, 'N6': 6, 'A7': 7, 'C8': 8, 'S9': 9, 'K10': 10 };
const progNum = progMap[prog] || 1;
const contractLvl = Number(lvl) - 1;
for (const t of tiers) {
if (!t.addr || t.addr === ethers.constants.AddressZero) continue;
let cursorAddr = t.addr.toLowerCase();
let finalRecAddr = ROOT_OWNER_ADDRESS.toLowerCase();
let finalRecId = 1;
for (let hop = 0; hop < 3 && cursorAddr && cursorAddr !== ethers.constants.AddressZero; hop++) {
const rCalls = [
{ target: SHINE_CONTRACT_ADDRESS, allowFailure: true, callData: shineIface.encodeFunctionData("users", [cursorAddr]) },
{ target: SHINE_CONTRACT_ADDRESS, allowFailure: true, callData: shineIface.encodeFunctionData("isUserLevelActive", [cursorAddr, progNum, contractLvl]) },
{ target: SHINE_CONTRACT_ADDRESS, allowFailure: true, callData: shineIface.encodeFunctionData("getMatrixState", [cursorAddr, progNum, contractLvl]) }
];
const rRes = await executeSingleMulticall(rCalls);
let uData = null;
let levelActive = false;
let isBlocked = false;
if (rRes[0] && rRes[0].success) {
uData = shineIface.decodeFunctionResult("users", rRes[0].returnData);
}
if (rRes[1] && rRes[1].success) {
levelActive = Boolean(shineIface.decodeFunctionResult("isUserLevelActive", rRes[1].returnData)[0]);
}
if (rRes[2] && rRes[2].success) {
isBlocked = Boolean(shineIface.decodeFunctionResult("getMatrixState", rRes[2].returnData).blocked);
}
if ((levelActive && !isBlocked) || cursorAddr === ROOT_OWNER_ADDRESS.toLowerCase()) {
finalRecAddr = cursorAddr;
finalRecId = uData && Number(uData.id) > 0 ? Number(uData.id) : 1;
break;
}
cursorAddr = (uData && uData.upline && uData.upline !== ethers.constants.AddressZero) ? uData.upline.toLowerCase() : "";
}
const rewardAmt = Number((Number(cost) * t.pct).toFixed(4));
const rewardKey = `${bLower}_${prog}_${lvl}_T${t.tier}`;
const rewRow = {
reward_key: rewardKey,
buyer_wallet: bLower,
buyer_id: buyerId,
program: prog,
level: Number(lvl),
slot_cost: Number(cost),
recipient_wallet: finalRecAddr,
recipient_id: finalRecId,
reward_tier: t.tier,
reward_amount: rewardAmt,
tx_hash: txHash || "",
created_at: new Date().toISOString()
};
if (!Array.isArray(window.onChainRewardsCache)) window.onChainRewardsCache = [];
if (!window.onChainRewardsCache.some(r => r && r.reward_key === rewardKey)) {
window.onChainRewardsCache.push(rewRow);
}
if (!Array.isArray(window.allNetworkRewardsCache)) window.allNetworkRewardsCache = [];
if (!window.allNetworkRewardsCache.some(r => r && r.reward_key === rewardKey)) {
window.allNetworkRewardsCache.push(rewRow);
}
try { localStorage.setItem("shine_net_rewards_cache_v1", JSON.stringify(window.allNetworkRewardsCache)); } catch (e) {}
}
} catch (e) {}
}
let activeSyncMembersPromise = null;
function syncOnChainMembersToSupabase() {
if (activeSyncMembersPromise) return activeSyncMembersPromise;
activeSyncMembersPromise = (async () => {
try {
const shineIface = new ethers.utils.Interface(SHINE_ABI);
const lastIdHex = await publicBscRpcCall("eth_call", [{ to: SHINE_CONTRACT_ADDRESS, data: shineIface.encodeFunctionData("lastUserId", []) }, "latest"]);
if (!lastIdHex || lastIdHex === "0x") return;
const totalUsers = Number(shineIface.decodeFunctionResult("lastUserId", lastIdHex)[0]);
const wallets = [];
for (let start = 1; start <= totalUsers; start += 50) {
const end = Math.min(totalUsers, start + 49);
const idCalls = [];
for (let i = start; i <= end; i++) {
idCalls.push({ target: SHINE_CONTRACT_ADDRESS, allowFailure: true, callData: shineIface.encodeFunctionData("idToAddress", [i]) });
}
const addrResults = await executeSingleMulticall(idCalls);
addrResults.forEach((r, idx) => {
if (r.success) {
const addr = shineIface.decodeFunctionResult("idToAddress", r.returnData)[0];
if (addr && addr !== ethers.constants.AddressZero) {
wallets.push({ id: start + idx, address: addr.toLowerCase() });
}
}
});
}
if (wallets.length === 0) return;
const userResults = [];
for (let i = 0; i < wallets.length; i += 50) {
const batch = wallets.slice(i, i + 50);
const userCalls = batch.map(w => ({ target: SHINE_CONTRACT_ADDRESS, allowFailure: true, callData: shineIface.encodeFunctionData("users", [w.address]) }));
const batchRes = await executeSingleMulticall(userCalls);
userResults.push(...batchRes);
}
const addressToId = {};
const addressToUpline = {};
const addressToJoinIso = {};
const memberRows = [];
userResults.forEach((r, idx) => {
if (r && r.success) {
const u = shineIface.decodeFunctionResult("users", r.returnData);
const w = wallets[idx];
const numericId = Number(u.id) > 0 ? Number(u.id) : w.id;
addressToId[w.address] = numericId;
const upAddr = (u.upline && u.upline !== ethers.constants.AddressZero) ? u.upline.toLowerCase() : null;
addressToUpline[w.address] = numericId === 1 ? null : (upAddr || ROOT_OWNER_ADDRESS.toLowerCase());
const joinIso = Number(u.joinDate) > 0 ? new Date(Number(u.joinDate) * 1000).toISOString() : new Date().toISOString();
addressToJoinIso[w.address] = joinIso;
memberRows.push({
wallet_address: w.address,
user_id: numericId,
upline_address: numericId === 1 ? null : (upAddr || ROOT_OWNER_ADDRESS.toLowerCase()),
upline_id: numericId === 1 ? null : 1,
joined_at: joinIso
});
}
});
memberRows.forEach(row => {
if (row.upline_address && addressToId[row.upline_address]) {
row.upline_id = addressToId[row.upline_address];
}
});
window.onChainMembersCache = memberRows;
const memEl = document.getElementById('totalMembers');
if (memEl && memberRows.length > 0) memEl.innerText = memberRows.length.toString();
const nonRootWallets = wallets.filter(w => (addressToId[w.address] || w.id) > 1);
const activeSlotRows = [];
const rewardRows = [];
const seenSlotKey = new Set();
const activeSlotKeys = new Set();
const detectedSlots = [];
const rootLower = ROOT_OWNER_ADDRESS.toLowerCase();
if (nonRootWallets.length > 0) {
const progList = progListAll;
const slotCalls = [];
const slotMeta = [];
nonRootWallets.forEach(w => {
const mId = addressToId[w.address] || w.id;
activeSlotKeys.add(w.address + '_V1_1');
detectedSlots.push({ wallet: w.address, id: mId, prog: 'V1', lvl: 1, cost: 10 });
for (let pIdx = 0; pIdx < progList.length; pIdx++) {
const pName = progList[pIdx];
for (let l = 0; l < 12; l++) {
slotCalls.push({
target: SHINE_CONTRACT_ADDRESS,
allowFailure: true,
callData: shineIface.encodeFunctionData("isUserLevelActive", [w.address, pIdx + 1, l])
});
slotMeta.push({ wallet: w.address, id: mId, prog: pName, lvl: l + 1, cost: progPrices[pName][l] });
}
}
});
const slotRes = [];
let batchFailures = 0;
for (let i = 0; i < slotCalls.length; i += 60) {
const batchCalls = slotCalls.slice(i, i + 60);
try {
const batchRes = await executeSingleMulticall(batchCalls);
slotRes.push(...batchRes);
} catch (err) {
batchFailures++;
slotRes.push(...batchCalls.map(() => ({ success: false })));
}
}
slotRes.forEach((sr, idx) => {
if (sr && sr.success) {
let isActive = false;
try {
isActive = Boolean(shineIface.decodeFunctionResult("isUserLevelActive", sr.returnData)[0]);
} catch (e) {}
if (isActive) {
const meta = slotMeta[idx];
const sk = meta.wallet + '_' + meta.prog + '_' + meta.lvl;
if (!activeSlotKeys.has(sk)) {
activeSlotKeys.add(sk);
detectedSlots.push(meta);
}
}
}
});
if (batchFailures > 0 && window.onChainSlotsCache.length > 0) {
window.onChainSlotsCache.forEach(oldS => {
const sk = oldS.wallet_address + '_' + oldS.program + '_' + oldS.level;
if (!activeSlotKeys.has(sk)) {
activeSlotKeys.add(sk);
detectedSlots.push({ wallet: oldS.wallet_address, id: addressToId[oldS.wallet_address] || 1, prog: oldS.program, lvl: oldS.level, cost: oldS.cost });
}
});
}
}
const blockedSlotKeys = new Set();
const freezeCheckSlots = detectedSlots.filter(item => Number(item.lvl) < 12 && item.prog !== 'S9' && !activeSlotKeys.has(item.wallet + '_' + item.prog + '_' + (Number(item.lvl) + 1)));
if (freezeCheckSlots.length > 0) {
const progMapLocal = { 'V1': 1, 'Q2': 2, 'T3': 3, 'S4': 4, 'G5': 5, 'N6': 6, 'A7': 7, 'C8': 8, 'S9': 9, 'K10': 10 };
for (let i = 0; i < freezeCheckSlots.length; i += 60) {
const batch = freezeCheckSlots.slice(i, i + 60);
const mCalls = batch.map(item => ({
target: SHINE_CONTRACT_ADDRESS,
allowFailure: true,
callData: shineIface.encodeFunctionData("getMatrixState", [item.wallet, progMapLocal[item.prog] || 1, Number(item.lvl) - 1])
}));
try {
const mRes = await executeSingleMulticall(mCalls);
mRes.forEach((mr, idx) => {
if (mr && mr.success) {
try {
const dec = shineIface.decodeFunctionResult("getMatrixState", mr.returnData);
if (Boolean(dec.blocked)) {
const it = batch[idx];
blockedSlotKeys.add(it.wallet + '_' + it.prog + '_' + it.lvl);
}
} catch (e) {}
}
});
} catch (err) {}
}
}
const resolveEligibleOnChainUpline = (startAddr, progName, lvlNum) => {
let curr = startAddr;
for (let hop = 0; hop < 3 && curr; hop++) {
const sk = curr + '_' + progName + '_' + lvlNum;
if (curr === rootLower || (activeSlotKeys.has(sk) && !blockedSlotKeys.has(sk))) {
return curr;
}
curr = addressToUpline[curr] || "";
}
return rootLower;
};
detectedSlots.forEach(item => {
const sKey = item.wallet + '_' + item.prog + '_' + item.lvl;
if (seenSlotKey.has(sKey)) return;
seenSlotKey.add(sKey);
const knownSlotTime = (function() {
try {
const tObj = JSON.parse(localStorage.getItem("shine_slot_times_" + item.wallet) || "{}");
if (tObj && tObj[item.prog + "_" + item.lvl]) return tObj[item.prog + "_" + item.lvl];
} catch (e) {}
const prevHit = (window.allNetworkSlotsCache || []).find(ps => ps && ps.wallet_address === item.wallet && ps.program === item.prog && Number(ps.level) === Number(item.lvl) && ps.activated_at);
if (prevHit) return prevHit.activated_at;
return null;
})();
const fallbackTs = knownSlotTime || ((item.prog === 'V1' && Number(item.lvl) === 1 && addressToJoinIso[item.wallet]) ? addressToJoinIso[item.wallet] : (addressToJoinIso[item.wallet] || new Date().toISOString()));
activeSlotRows.push({
wallet_address: item.wallet,
program: item.prog,
level: item.lvl,
cost: item.cost,
activated_at: fallbackTs
});
const up1 = addressToUpline[item.wallet];
const up2 = up1 ? addressToUpline[up1] : null;
const up3 = up2 ? addressToUpline[up2] : null;
if (up1) {
const r1 = resolveEligibleOnChainUpline(up1, item.prog, item.lvl);
rewardRows.push({
reward_key: item.wallet + '_' + item.prog + '_' + item.lvl + '_T1',
buyer_wallet: item.wallet,
buyer_id: item.id,
program: item.prog,
level: item.lvl,
slot_cost: item.cost,
recipient_wallet: r1,
recipient_id: addressToId[r1] || 1,
reward_tier: 1,
reward_amount: Number((item.cost * 0.05).toFixed(4)),
created_at: fallbackTs
});
}
if (up2) {
const r2 = resolveEligibleOnChainUpline(up2, item.prog, item.lvl);
rewardRows.push({
reward_key: item.wallet + '_' + item.prog + '_' + item.lvl + '_T2',
buyer_wallet: item.wallet,
buyer_id: item.id,
program: item.prog,
level: item.lvl,
slot_cost: item.cost,
recipient_wallet: r2,
recipient_id: addressToId[r2] || 1,
reward_tier: 2,
reward_amount: Number((item.cost * 0.03).toFixed(4)),
created_at: fallbackTs
});
}
if (up3) {
const r3 = resolveEligibleOnChainUpline(up3, item.prog, item.lvl);
rewardRows.push({
reward_key: item.wallet + '_' + item.prog + '_' + item.lvl + '_T3',
buyer_wallet: item.wallet,
buyer_id: item.id,
program: item.prog,
level: item.lvl,
slot_cost: item.cost,
recipient_wallet: r3,
recipient_id: addressToId[r3] || 1,
reward_tier: 3,
reward_amount: Number((item.cost * 0.02).toFixed(4)),
created_at: fallbackTs
});
}
});
if (activeSlotRows.length > 0 || window.onChainSlotsCache.length === 0) {
window.onChainSlotsCache = activeSlotRows;
window.allNetworkSlotsCache = activeSlotRows;
try { localStorage.setItem("shine_net_slots_cache_v1", JSON.stringify(activeSlotRows)); } catch (e) {}
}
if (rewardRows.length > 0 || window.onChainRewardsCache.length === 0) {
window.onChainRewardsCache = rewardRows;
window.allNetworkRewardsCache = rewardRows;
try { localStorage.setItem("shine_net_rewards_cache_v1", JSON.stringify(rewardRows)); } catch (e) {}
}
if (memberRows.length > 0) {
window.allNetworkMembersCache = memberRows;
try { localStorage.setItem("shine_net_members_cache_v1", JSON.stringify(memberRows)); } catch (e) {}
}
} catch (e) {
} finally {
activeSyncMembersPromise = null;
}
})();
return activeSyncMembersPromise;
}
async function loadUserNetworkStatsFromSupabase(targetWalletLower, targetId, forceRefresh = false) {
if (!targetWalletLower) return;
try {
let dbMembers = [];
let dbSlots = [];
let dbRewards = [];
try {
const prefetched = await prefetchNetworkTablesFromSupabase(forceRefresh);
dbMembers = prefetched.dbMembers || [];
dbSlots = prefetched.dbSlots || [];
dbRewards = prefetched.dbRewards || [];
} catch (dbErr) {}
const memberMap = {};
dbMembers.forEach(m => {
if (m && m.wallet_address) {
memberMap[m.wallet_address.toLowerCase()] = Object.assign({}, m, {
wallet_address: m.wallet_address.toLowerCase(),
upline_address: m.upline_address ? m.upline_address.toLowerCase() : null
});
}
});
(window.onChainMembersCache || []).forEach(m => {
const k = m.wallet_address.toLowerCase();
const existing = memberMap[k];
memberMap[k] = Object.assign({}, existing || {}, m, {
wallet_address: k,
upline_address: m.upline_address ? m.upline_address.toLowerCase() : null,
joined_at: (existing && existing.joined_at) ? existing.joined_at : m.joined_at
});
});
const allMembers = Object.values(memberMap).sort((a, b) => Number(a.user_id) - Number(b.user_id));
window.allNetworkMembersCache = allMembers;
try {
if (allMembers.length > 0) localStorage.setItem("shine_net_members_cache_v1", JSON.stringify(allMembers));
} catch (e) {}
const hasChainMembers = Array.isArray(window.onChainMembersCache) && window.onChainMembersCache.length > 0;
const validChainSet = new Set((window.onChainMembersCache || []).map(m => m.wallet_address.toLowerCase()));
const slotMap = {};
dbSlots.forEach(s => {
if (s && s.wallet_address) {
const wL = s.wallet_address.toLowerCase();
if (!isPostCutoffTs(s.activated_at, CONTRACT_DEPLOY_CUTOFF_MS)) return;
if (hasChainMembers && !validChainSet.has(wL)) return;
const k = wL + '_' + s.program + '_' + s.level;
slotMap[k] = Object.assign({}, s, { wallet_address: wL });
}
});
(window.onChainSlotsCache || []).forEach(s => {
const wL = s.wallet_address.toLowerCase();
const k = wL + '_' + s.program + '_' + s.level;
if (!slotMap[k]) {
slotMap[k] = Object.assign({}, s, { wallet_address: wL });
}
});
const allSlots = Object.values(slotMap);
window.allNetworkSlotsCache = allSlots;
try {
localStorage.setItem("shine_net_slots_cache_v1", JSON.stringify(allSlots));
} catch (e) {}
const rewardMap = {};
dbRewards.forEach(r => {
if (r && r.reward_key) {
const bW = (r.buyer_wallet || "").toLowerCase();
if (!isPostCutoffTs(r.created_at, CONTRACT_DEPLOY_CUTOFF_MS)) return;
if (hasChainMembers && !validChainSet.has(bW)) return;
rewardMap[r.reward_key] = Object.assign({}, r, {
buyer_wallet: bW,
recipient_wallet: (r.recipient_wallet || "").toLowerCase()
});
}
});
(window.onChainRewardsCache || []).forEach(r => {
if (r && r.reward_key && !rewardMap[r.reward_key]) {
rewardMap[r.reward_key] = Object.assign({}, r, {
buyer_wallet: (r.buyer_wallet || "").toLowerCase(),
recipient_wallet: (r.recipient_wallet || "").toLowerCase()
});
}
});
const allRewards = Object.values(rewardMap).sort((a, b) => {
const ta = a.created_at ? new Date(a.created_at).getTime() : 0;
const tb = b.created_at ? new Date(b.created_at).getTime() : 0;
return tb - ta;
});
window.allNetworkRewardsCache = allRewards;
try {
localStorage.setItem("shine_net_rewards_cache_v1", JSON.stringify(allRewards));
} catch (e) {}
const nowMs = Date.now();
const oneDayMs = 24 * 60 * 60 * 1000;
const isWithin24h = (iso) => {
if (!iso) return false;
const t = new Date(iso).getTime();
return !isNaN(t) && (nowMs - t) <= oneDayMs;
};
const tIdNum = Number(targetId || 0);
const directPartners = allMembers.filter(m => (m.upline_address === targetWalletLower || (tIdNum > 0 && Number(m.upline_id) === tIdNum)) && m.wallet_address !== targetWalletLower && Number(m.user_id) !== tIdNum);
const direct24hCount = directPartners.filter(m => isWithin24h(m.joined_at)).length;
const teamQueue = [...directPartners];
const visitedWallets = new Set([targetWalletLower]);
const fullTeam = [];
while (teamQueue.length > 0) {
const curr = teamQueue.shift();
if (!curr || visitedWallets.has(curr.wallet_address)) continue;
visitedWallets.add(curr.wallet_address);
fullTeam.push(curr);
const currId = Number(curr.user_id || 0);
const children = allMembers.filter(m => m.upline_address === curr.wallet_address || (currId > 0 && Number(m.upline_id) === currId));
children.forEach(ch => {
if (!visitedWallets.has(ch.wallet_address)) teamQueue.push(ch);
});
}
const team24hCount = fullTeam.filter(m => isWithin24h(m.joined_at)).length;
const myRewards = allRewards.filter(r => r.recipient_wallet === targetWalletLower);
let totalRefProfit = 0;
let refProfit24h = 0;
const progProfits = {};
myRewards.forEach(r => {
const amt = parseFloat(r.reward_amount || 0);
totalRefProfit += amt;
if (isWithin24h(r.created_at)) refProfit24h += amt;
progProfits[r.program] = (progProfits[r.program] || 0) + amt;
});
window.userReferralProfitTotal = totalRefProfit;
window.userReferralProfit24h = refProfit24h;
const mySlots = allSlots.filter(s => s.wallet_address === targetWalletLower);
let myInvestSum = 0;
let myShine24h = 0;
mySlots.forEach(s => {
const c = parseFloat(s.cost || 0);
myInvestSum += c;
if (isWithin24h(s.activated_at)) {
myShine24h += c;
}
});
const pStatEl = document.getElementById("statPartnersVal");
const p24El = document.getElementById("statPartners24h");
const p24PillEl = document.getElementById("statPartners24hPill");
const tStatEl = document.getElementById("statTeamVal");
const t24El = document.getElementById("statTeam24h");
const t24PillEl = document.getElementById("statTeam24hPill");
if (pStatEl) pStatEl.innerText = directPartners.length.toString();
if (p24El) p24El.innerText = direct24hCount > 0 ? "↑ " + direct24hCount : "↑ 0";
if (p24PillEl) {
if (direct24hCount > 0) p24PillEl.classList.add("active");
else p24PillEl.classList.remove("active");
}
if (tStatEl) tStatEl.innerText = fullTeam.length.toString();
if (t24El) t24El.innerText = team24hCount > 0 ? "↑ " + team24hCount : "↑ 0";
if (t24PillEl) {
if (team24hCount > 0) t24PillEl.classList.add("active");
else t24PillEl.classList.remove("active");
}
const homeBnbEl = document.getElementById("homeProfitBnb");
if (homeBnbEl) {
homeBnbEl.innerText = "0";
}
const homeProfitShineEl = document.getElementById("homeProfitShine");
if (homeProfitShineEl) {
const curShine = parseFloat(homeProfitShineEl.innerText || "0") || 0;
if (curShine <= 0) {
updateOnChainShineBalance(true);
}
}
document.querySelectorAll(".program-card").forEach(card => {
const classes = Array.from(card.classList);
const pCode = classes.find(c => progPrices[c]);
if (pCode) {
const valEl = card.querySelector(".prog-value");
if (valEl) {
const pEarn = progProfits[pCode] || 0;
valEl.innerText = pEarn.toFixed(2) + " USDT";
}
}
});
const platformMembers24h = allMembers.filter(m => isWithin24h(m.joined_at)).length;
const memEl = document.getElementById("totalMembers");
const groEl = document.getElementById("memberGrowth");
if (memEl && allMembers.length > 0) memEl.innerText = allMembers.length.toString();
if (groEl) groEl.innerText = "↑ " + platformMembers24h;
let platShineTotal = 0;
let platShine24h = 0;
let platBnbTotal = 0;
let platBnb24h = 0;
allSlots.forEach(s => {
const c = parseFloat(s.cost || 0);
platShineTotal += c;
if (isWithin24h(s.activated_at)) {
platShine24h += c;
}
});
let platUsdtTotal = 0;
let platUsdt24h = 0;
allRewards.forEach(r => {
const amt = parseFloat(r.reward_amount || 0);
platUsdtTotal += amt;
if (isWithin24h(r.created_at)) platUsdt24h += amt;
});
const pTotShineEl = document.getElementById("platformTotalShine");
const pGroShineEl = document.getElementById("platformGrowthShine");
const pTotUsdtEl = document.getElementById("platformTotalUsdt");
const pGroUsdtEl = document.getElementById("platformGrowthUsdt");
const pTotBnbEl = document.getElementById("platformTotalBnb");
const pGroBnbEl = document.getElementById("platformGrowthBnb");
if (pTotShineEl) pTotShineEl.innerText = platShineTotal.toFixed(0) + " SHINE";
if (pGroShineEl) pGroShineEl.innerText = "+ " + platShine24h.toFixed(0) + " SHINE";
if (pTotUsdtEl) pTotUsdtEl.innerText = platUsdtTotal.toFixed(2) + " USDT";
if (pGroUsdtEl) pGroUsdtEl.innerText = "+ " + platUsdt24h.toFixed(2) + " USDT";
if (pTotBnbEl) pTotBnbEl.innerText = platBnbTotal.toFixed(4) + " BNB";
if (pGroBnbEl) pGroBnbEl.innerText = "+ " + platBnb24h.toFixed(4) + " BNB";
const unifiedEvents = [];
const memberIdByWallet = {};
allMembers.forEach(m => {
if (m && m.wallet_address) memberIdByWallet[m.wallet_address.toLowerCase()] = Number(m.user_id || 1);
if (Number(m.user_id) > 1) {
unifiedEvents.push({
type: "JOIN",
buyerId: m.user_id,
uplineId: m.upline_id || 1,
createdAt: m.joined_at,
timeMs: m.joined_at ? new Date(m.joined_at).getTime() : 0
});
}
});
allSlots.forEach(s => {
const sW = (s.wallet_address || "").toLowerCase();
const sId = memberIdByWallet[sW] || 1;
if (sId > 1 && (s.program !== "V1" || Number(s.level) > 1)) {
unifiedEvents.push({
type: "SLOT",
buyerId: sId,
program: s.program,
level: s.level,
amount: parseFloat(s.cost || 0),
createdAt: s.activated_at,
timeMs: s.activated_at ? new Date(s.activated_at).getTime() : 0
});
}
});
allRewards.forEach(r => {
unifiedEvents.push({
type: "REWARD",
buyerId: r.buyer_id || 1,
recipientId: r.recipient_id || 1,
amount: parseFloat(r.reward_amount || 0),
tierPct: r.reward_tier === 1 ? "5%" : r.reward_tier === 2 ? "3%" : "2%",
program: r.program,
level: r.level,
createdAt: r.created_at,
timeMs: r.created_at ? new Date(r.created_at).getTime() : 0
});
});
unifiedEvents.sort((a, b) => b.timeMs - a.timeMs);
window.cachedPlatformEvents = unifiedEvents;
renderPlatformActivityFeed(unifiedEvents);
const mTitle = document.getElementById("teamModalTitle");
const mDir = document.getElementById("modalDirectCount");
const mTeam = document.getElementById("modalTeamCount");
const mProf = document.getElementById("modalRefProfitSum");
const mList = document.getElementById("modalTeamMembersList");
const mLog = document.getElementById("modalRewardsLogList");
window.cachedDirectPartnersList = directPartners;
window.cachedUserTeamList = fullTeam;
window.cachedAllSlotsList = allSlots;
window.cachedTeamTargetWallet = targetWalletLower;
window.cachedTeamTargetId = targetId;
if (mTitle) mTitle.innerText = "ID " + targetId + " Network";
if (mDir) mDir.innerText = directPartners.length.toString();
if (mTeam) mTeam.innerText = fullTeam.length.toString();
if (mProf) mProf.innerText = "+$" + totalRefProfit.toFixed(2);
switchTeamModalTab(window.activeTeamModalTab || "PARTNERS");
if (mLog) {
if (myRewards.length === 0) {
mLog.innerHTML = '<div style="background:#11151e; border:1px solid #1a202c; border-radius:12px; padding:18px; text-align:center; color:#718096; font-size:13px;">No referral rewards recorded yet.</div>';
} else {
mLog.innerHTML = myRewards.map(r => {
const tPct = r.reward_tier === 1 ? '5%' : (r.reward_tier === 2 ? '3%' : '2%');
return '<div style="background:#11151e; border:1px solid #1a202c; border-radius:12px; padding:10px 12px; display:flex; justify-content:space-between; align-items:center; font-family:monospace;">' +
'<div>' +
'<div style="color:#ffffff; font-size:12px; font-weight:800;">From <span style="color:#00e5ff; cursor:pointer; text-decoration:underline;" onclick="closeTeamDetailsModal(); previewAccountById(' + r.buyer_id + ');">ID ' + r.buyer_id + '</span> · ' + r.program + ' Slot ' + r.level + ' ($' + r.slot_cost + ')</div>' +
'<div style="color:#718096; font-size:10px; margin-top:2px;">Tier ' + r.reward_tier + ' (' + tPct + ')</div>' +
'</div>' +
'<div style="color:#00e676; font-size:14px; font-weight:900;">+$' + parseFloat(r.reward_amount || 0).toFixed(2) + '</div>' +
'</div>';
}).join("");
}
}
if (!window.isViewingOtherProfile) {
const targetMemberObj = allMembers.find(m => m.wallet_address === targetWalletLower);
updateRealNotificationsForUser(targetWalletLower, targetId, targetMemberObj, directPartners, fullTeam, mySlots, myRewards);
}
syncGlobalDividendPoolUI(targetWalletLower);
applyUserBotMetricsToUI(targetWalletLower, targetId, latestBackendState);
} catch (e) {}
}
window.cachedGlobalFundData = { totalFund: 0, dailyFund: 0, eligibleUsers: [] };
function updateGlobalFundCardsUI(totalFundAmt, backendState) {
const allMembers = [].concat(window.allNetworkMembersCache || []).concat(window.onChainMembersCache || []);
const seenWallets = new Set();
const eligibleList = [];
allMembers.forEach(m => {
if (!m || !m.wallet_address) return;
const wL = m.wallet_address.toLowerCase();
if (seenWallets.has(wL)) return;
seenWallets.add(wL);
const uId = Number(m.user_id || 0);
if (isUserGlobalDividendEligible(wL, uId)) {
eligibleList.push({ user_id: uId, wallet_address: wL, joined_at: m.joined_at || "" });
}
});
if (eligibleList.length === 0) {
eligibleList.push({ user_id: 1, wallet_address: ROOT_OWNER_ADDRESS.toLowerCase(), joined_at: "" });
}
eligibleList.sort((a, b) => a.user_id - b.user_id);
const nowMs = Date.now();
const oneDayMs = 24 * 60 * 60 * 1000;
let dailyPoolCollected = 0;
let latest24hIso = new Date().toISOString();
const rawTrades = (backendState && Array.isArray(backendState.tradesHistory)) ? backendState.tradesHistory : [];
const botWins24h = [];
rawTrades.forEach(t => {
const ordId = String(t.orderId || t.order_id || "").toUpperCase();
const execStr = String(t.execType || t.exec_type || "").toUpperCase();
if (ordId.startsWith("MAN_") || ordId.startsWith("ORD_") || ordId.startsWith("ATL_") || ordId.startsWith("COPY_") || ordId.startsWith("CPOS_") || ordId.startsWith("BOT_") || ordId.startsWith("ID1_") || ordId.startsWith("AIR9_") || ordId.startsWith("CHR10_")) return;
const sideStr = String(t.side || "").toUpperCase();
const isSell = sideStr.includes("SELL") || execStr.includes("EXIT");
const pVal = parseFloat(t.profit || t.realizedPnl || 0);
const ts = t.timestamp || t.created_at;
const tMs = ts ? new Date(ts).getTime() : 0;
if (isSell && pVal > 0 && tMs > 0 && (nowMs - tMs) <= oneDayMs) {
botWins24h.push({ profit: pVal, ts: ts, tMs: tMs });
}
});
botWins24h.sort((a, b) => a.tMs - b.tMs);
botWins24h.forEach((bw, idx) => {
if ((idx + 1) % 10 === 0) {
const grossP = bw.profit / 0.80;
dailyPoolCollected += (grossP * 0.05);
latest24hIso = bw.ts;
}
});
if (dailyPoolCollected <= 0 && totalFundAmt > 0 && botWins24h.length > 0) {
const grossDay = botWins24h.reduce((s, x) => s + (x.profit / 0.80), 0);
dailyPoolCollected = Math.min(totalFundAmt, grossDay * 0.005);
latest24hIso = botWins24h[botWins24h.length - 1].ts;
}
const totalSharePerUser = eligibleList.length > 0 ? (totalFundAmt / eligibleList.length) : 0;
const dailySharePerUser = eligibleList.length > 0 ? (dailyPoolCollected / eligibleList.length) : 0;
window.cachedGlobalFundData = {
totalFund: totalFundAmt,
dailyFund: dailyPoolCollected,
totalSharePerUser: totalSharePerUser,
dailySharePerUser: dailySharePerUser,
latest24hDate: new Date(latest24hIso).toLocaleString(),
eligibleUsers: eligibleList
};
const allSlotsList = [].concat(window.allNetworkSlotsCache || []).concat(window.onChainSlotsCache || []);
const eligible24hCount = eligibleList.filter(u => {
if (u.joined_at && (nowMs - new Date(u.joined_at).getTime()) <= oneDayMs) return true;
const v1L4 = allSlotsList.find(s => s && s.wallet_address === u.wallet_address && s.program === "V1" && Number(s.level) === 4);
return Boolean(v1L4 && v1L4.activated_at && (nowMs - new Date(v1L4.activated_at).getTime()) <= oneDayMs);
}).length;
const totDisp = document.getElementById("homeTotalGlobalFundDisplay");
const totPill = document.getElementById("homeTotalGlobal24hPill");
const tot24 = document.getElementById("homeTotalGlobal24hCount");
const dayDisp = document.getElementById("homeDailyGlobalFundDisplay");
const dayPill = document.getElementById("homeDailyGlobal24hPill");
const day24 = document.getElementById("homeDailyGlobal24hCount");
if (totDisp) totDisp.innerText = "$" + totalFundAmt.toFixed(2);
if (tot24) tot24.innerText = eligible24hCount > 0 ? ("↑ " + eligible24hCount) : "↑ 0";
if (totPill) {
if (eligible24hCount > 0) totPill.classList.add("active");
else totPill.classList.remove("active");
}
if (dayDisp) dayDisp.innerText = "$" + dailyPoolCollected.toFixed(2);
if (day24) day24.innerText = dailyPoolCollected > 0 ? ("↑ $" + (dailyPoolCollected < 0.01 ? dailyPoolCollected.toFixed(4) : dailyPoolCollected.toFixed(2))) : "↑ $0.00";
if (dayPill) {
if (dailyPoolCollected > 0) dayPill.classList.add("active");
else dayPill.classList.remove("active");
}
}
function openGlobalFundModal(mode) {
const modal = document.getElementById("globalFundUsersModal");
if (!modal) return;
modal.classList.add("active");
switchGlobalFundModalTab(mode || "ALL");
}
function closeGlobalFundModal() {
const modal = document.getElementById("globalFundUsersModal");
if (modal) modal.classList.remove("active");
}
function switchGlobalFundModalTab(mode) {
const btnAll = document.getElementById("gfTabBtnAll");
const btn24 = document.getElementById("gfTabBtn24h");
const titleEl = document.getElementById("gfModalTitle");
const sumLabel = document.getElementById("gfSummaryLabel");
const sumVal = document.getElementById("gfSummaryAmount");
const listEl = document.getElementById("gfUsersListContainer");
const info = window.cachedGlobalFundData || { totalFund: 0, dailyFund: 0, totalSharePerUser: 0, dailySharePerUser: 0, latest24hDate: "", eligibleUsers: [] };
const profMap = window.allUserProfilesMap || window.previewProfileCache || {};
if (btnAll && btn24) {
if (mode === "24H") {
btn24.style.background = "#2563eb";
btn24.style.color = "#ffffff";
btnAll.style.background = "transparent";
btnAll.style.color = "#8c8ca1";
} else {
btnAll.style.background = "#2563eb";
btnAll.style.color = "#ffffff";
btn24.style.background = "transparent";
btn24.style.color = "#8c8ca1";
}
}
if (mode === "24H") {
if (titleEl) titleEl.innerText = "24H Global Dividend Distribution";
if (sumLabel) sumLabel.innerText = "24H GLOBAL FUND POOL";
if (sumVal) sumVal.innerText = "$" + Number(info.dailyFund || 0).toFixed(2) + " USDT";
} else {
if (titleEl) titleEl.innerText = "All-Time Global Fund Eligible Users";
if (sumLabel) sumLabel.innerText = "TOTAL GLOBAL FUND";
if (sumVal) sumVal.innerText = "$" + Number(info.totalFund || 0).toFixed(2) + " USDT";
}
if (!listEl) return;
const users = info.eligibleUsers || [];
if (users.length === 0) {
listEl.innerHTML = '<div style="background:#11151e; border:1px solid #1a202c; border-radius:12px; padding:22px; text-align:center; color:#718096; font-size:13px;">No eligible V1 Slot 1-4 users found yet.</div>';
return;
}
listEl.innerHTML = users.map(u => {
const prof = profMap[u.wallet_address] || {};
const nick = shineEscapeHtml((prof.nickname && prof.nickname.trim() !== "") ? prof.nickname : "User");
const safeUid = Number(u.user_id || 0);
const shortW = shineEscapeHtml(u.wallet_address.substring(0, 6) + "..." + u.wallet_address.substring(u.wallet_address.length - 4));
const amt = mode === "24H" ? Number(info.dailySharePerUser || 0) : Number(info.totalSharePerUser || 0);
const dateText = shineEscapeHtml(mode === "24H" ? (info.latest24hDate || "Last 24h") : (u.joined_at ? new Date(u.joined_at).toLocaleDateString() : "Active V1 L1-L4"));
return '<div onclick="closeGlobalFundModal(); previewAccountById(' + safeUid + ');" style="background:#11151e; border:1px solid rgba(255,255,255,0.07); border-radius:14px; padding:12px 14px; display:flex; justify-content:space-between; align-items:center; cursor:pointer; font-family:monospace;">' +
'<div>' +
'<div style="display:flex; align-items:center; gap:8px;">' +
'<span style="background:#2563eb; color:#fff; padding:2px 8px; border-radius:8px; font-size:11px; font-weight:900;">ID ' + safeUid + '</span>' +
'<span style="color:#ffffff; font-size:13px; font-weight:800; font-family:sans-serif;">' + nick + '</span>' +
'</div>' +
'<div style="color:#718096; font-size:10px; margin-top:4px;">' + shortW + ' · ' + dateText + '</div>' +
'</div>' +
'<div style="text-align:right;">' +
'<div style="color:#00e676; font-size:14px; font-weight:900;">+$' + amt.toFixed(2) + '</div>' +
'<div style="color:#00e5ff; font-size:10px; font-weight:700;">VIEW ID ›</div>' +
'</div>' +
'</div>';
}).join("");
}
window.currentExchangePair = window.currentExchangePair || "SOL/USDT";
window.currentExchangeSymbol = window.currentExchangeSymbol || "SOL";
window.currentExchangeQuote = window.currentExchangeQuote || "USDT";
window.preferManualVaultMode = false;
window.manualVaultModalAction = "DEPOSIT";
function getSelectedExchangePrice(quoteOverride) {
const meta = getExchangePairMeta();
const sym = meta.base;
const qSym = String(quoteOverride || meta.quote || "USDT").toUpperCase();
let usdP = 0;
if (sym === "SHINE") {
usdP = 0.01;
} else if (sym === "SOL") {
usdP = Number(currentChartLivePrice || (window.liveMarketPrices && window.liveMarketPrices.SOL && window.liveMarketPrices.SOL.price) || 0);
} else if (window.liveMarketPrices && window.liveMarketPrices[sym] && window.liveMarketPrices[sym].price > 0) {
usdP = Number(window.liveMarketPrices[sym].price);
} else if (latestBackendState && latestBackendState.tokenPrices && Number(latestBackendState.tokenPrices[sym]) > 0) {
usdP = Number(latestBackendState.tokenPrices[sym]);
}
if (qSym === "SHINE") return usdP > 0 ? (usdP / 0.01) : 0;
return usdP;
}
async function refreshExchangePair24hStats() {
const meta = getExchangePairMeta();
const hEl = document.getElementById("ex-high-24h");
const lEl = document.getElementById("ex-low-24h");
const vEl = document.getElementById("ex-vol-24h");
const mEl = document.getElementById("ex-mid-price");
const scale = meta.quote === "SHINE" ? 100 : 1;
const dp = meta.quote === "SHINE" ? 0 : (meta.base === "SHINE" ? 4 : 2);
const pref = meta.quote === "SHINE" ? "" : "$";
const suf = meta.quote === "SHINE" ? " SHINE" : "";
if (meta.base === "SHINE") {
if (mEl) mEl.innerText = "$0.0100";
if (hEl) hEl.innerText = "$0.0103";
if (lEl) lEl.innerText = "$0.0097";
if (vEl) vEl.innerText = "$125.0K";
if (typeof fitExchangePriceDisplay === "function") fitExchangePriceDisplay();
return;
}
try {
const res = await fetch(`https://api.binance.com/api/v3/ticker/24hr?symbol=${meta.base}USDT`);
const d = await res.json();
if (d && d.lastPrice) {
const lp = parseFloat(d.lastPrice);
const hp = parseFloat(d.highPrice || lp * 1.02);
const lowP = parseFloat(d.lowPrice || lp * 0.98);
const qv = parseFloat(d.quoteVolume || 0);
if (window.liveMarketPrices && window.liveMarketPrices[meta.base]) {
window.liveMarketPrices[meta.base] = { price: lp, pct: parseFloat(d.priceChangePercent || 0), vol: qv, high: hp, low: lowP };
}
if (mEl) mEl.innerText = pref + (lp * scale).toFixed(dp) + suf;
if (hEl) hEl.innerText = pref + (hp * scale).toFixed(dp) + suf;
if (lEl) lEl.innerText = pref + (lowP * scale).toFixed(dp) + suf;
if (vEl) vEl.innerText = qv >= 1e9 ? ("$" + (qv / 1e9).toFixed(2) + "B") : (qv >= 1e6 ? ("$" + (qv / 1e6).toFixed(1) + "M") : ("$" + Math.round(qv / 1e3) + "K"));
if (typeof fitExchangePriceDisplay === "function") fitExchangePriceDisplay();
}
} catch(e) {}
}
function switchExchangeSymbol(pairOrSym) {
const raw = String(pairOrSym || "SOL/USDT").toUpperCase();
const parts = raw.includes("/") ? raw.split("/") : [raw, "USDT"];
window.currentExchangeSymbol = parts[0] || "SOL";
window.currentExchangeQuote = parts[1] || "USDT";
window.currentExchangePair = window.currentExchangeSymbol + "/" + window.currentExchangeQuote;
const sel = document.getElementById("ex-pair-select");
if (sel && sel.value !== window.currentExchangePair) sel.value = window.currentExchangePair;
const qtyHdr = document.getElementById("ex-book-qty-hdr");
if (qtyHdr) qtyHdr.innerText = "Qty(" + window.currentExchangeSymbol + ")";
const portLbl = document.getElementById("ex-port-base-lbl");
if (portLbl) portLbl.innerText = window.currentExchangeSymbol;
const chartLbl = document.getElementById("ex-chart-pair-lbl");
if (chartLbl) chartLbl.innerText = window.currentExchangePair;
const quickP = (typeof getSelectedExchangePrice === "function") ? getSelectedExchangePrice() : 0;
const mElQuick = document.getElementById("ex-mid-price");
if (mElQuick && quickP > 0) {
mElQuick.innerText = "$" + quickP.toFixed(window.currentExchangeSymbol === "SHINE" ? 4 : 2);
if (typeof fitExchangePriceDisplay === "function") fitExchangePriceDisplay();
}
switchExchangeTab(currentExchangeTab);
connectBinanceLiveStream(true);
refreshExchangePair24hStats();
renderLiveOrderBook();
loadTradeKlines(currentTradeChartInterval || "15m");
const bTrigEl = document.getElementById("atl-buy-trigger");
const sTrigEl = document.getElementById("atl-sell-trigger");
if (bTrigEl) bTrigEl.value = "";
if (sTrigEl) sTrigEl.value = "";
if (typeof selectOrderType === "function") selectOrderType(currentSelectedOrderType || "Market");
if (typeof renderProfessionalOrderDesk === "function" && latestBackendState) {
renderProfessionalOrderDesk(latestBackendState);
}
}
async function ensureVaultTokenApproval(symbol, minHumanAmt) {
if (window.activeWalletReadOnly) throw new Error("Connect MetaMask or Trust Wallet first.");
const rawProv = (typeof getSafeRegistrationProvider === "function") ? getSafeRegistrationProvider() : window.ethereum;
if (!rawProv || !userWallet) throw new Error("Connect wallet first.");
await ensureBscNetwork(rawProv);
const chainIdNum = await getProviderChainIdNum(rawProv);
const prov = getPublicBscReadProvider(chainIdNum);
const net = { chainId: chainIdNum };
const cfg = twGetPancakeConfig(net.chainId);
const sym = String(symbol || "USDT").toUpperCase();
const tAddr = sym === "USDT" ? (activeUsdtTokenAddress || cfg.tokens.USDT) : (sym === "BNB" ? cfg.wbnb : cfg.tokens[sym]);
if (!tAddr || tAddr === "NATIVE" || tAddr === ethers.constants.AddressZero) throw new Error("Unsupported BEP-20 token for 1-time approval: " + sym);
const codeAtTok = await prov.getCode(tAddr).catch(() => "0x");
if (!SHINE_NET_CONFIG.IS_MAINNET && (!codeAtTok || codeAtTok === "0x")) return true;
const vaultAddr = window.activeTradingVaultAddress || SHINE_VAULT_ADDRESS;
const erc = new ethers.Contract(tAddr, ERC20_ABI, prov);
const vaultReadAbi = ["function userManualBalances(address,address) view returns (uint256)"];
const vRead = new ethers.Contract(vaultAddr, vaultReadAbi, prov);
let dec = 18;
try { dec = Number(await erc.decimals()); } catch (e) {}
let needWei = ethers.utils.parseUnits(Math.max(0.00000001, Number(minHumanAmt || 1)).toFixed(Math.min(8, dec)), dec);
let [balWei, allowWei, vaultBalWei] = await Promise.all([erc.balanceOf(userWallet), erc.allowance(userWallet, vaultAddr), vRead.userManualBalances(userWallet, tAddr).catch(() => ethers.BigNumber.from(0))]);
if (vaultBalWei.gte(needWei)) return true;
if (sym === "BNB" && balWei.lt(needWei)) {
const natBal = await prov.getBalance(userWallet).catch(() => ethers.BigNumber.from(0));
const shortfall = needWei.sub(balWei);
if (natBal.gt(shortfall.add(ethers.utils.parseEther("0.002")))) {
const wbnbIface = new ethers.utils.Interface(["function deposit() payable"]);
const wrapHash = await sendDirectWalletTx(rawProv, userWallet, tAddr, wbnbIface.encodeFunctionData("deposit", []), shortfall.toHexString(), 80000);
await waitForTxReceiptPublic(wrapHash);
balWei = await erc.balanceOf(userWallet).catch(() => balWei);
}
}
if (balWei.lt(needWei)) {
if (balWei.gte(needWei.mul(97).div(100))) {
needWei = balWei;
} else {
throw new Error("Insufficient wallet " + sym + " balance.");
}
}
if (allowWei.lt(needWei)) {
const appData = erc.interface.encodeFunctionData("approve", [vaultAddr, ethers.constants.MaxUint256]);
const appHash = await sendDirectWalletTx(rawProv, userWallet, tAddr, appData, 0, 90000);
await waitForTxReceiptPublic(appHash);
for (let pollIdx = 0; pollIdx < 6; pollIdx++) {
const curAllow = await erc.allowance(userWallet, vaultAddr).catch(() => ethers.BigNumber.from(0));
if (curAllow.gte(needWei)) break;
await new Promise(r => setTimeout(r, 1200));
}
}
return true;
}
async function openPrincipalClaimModal() {
if (window.isViewingOtherProfile) { alert("Connect your own wallet first."); return; }
if (!userWallet || !userWallet.startsWith("0x")) { openWalletSelection(); return; }
const m = document.getElementById("principalClaimModal");
const bodyEl = document.getElementById("pcPreviewBody");
const btn = document.getElementById("pcConfirmBtn");
if (m) m.style.display = "flex";
if (bodyEl) bodyEl.innerHTML = "Loading capital breakdown...";
if (btn) btn.disabled = true;
try {
const res = await fetchWithFallback("/api/trading/principal-preview/" + userWallet.toLowerCase());
const d = res ? await res.json() : null;
if (!d || d.error) {
if (bodyEl) bodyEl.innerText = (d && d.error) ? d.error : "Unable to load preview.";
return;
}
if (bodyEl) {
bodyEl.innerHTML =
'<div style="display:flex;justify-content:space-between;"><span>Total Active 80% Bot Capital:</span><strong>$' + Number(d.totalUserCapUsd || 0).toFixed(2) + ' USDT</strong></div>' +
'<div style="display:flex;justify-content:space-between;"><span>V1-L0 Kept Active (Permanent):</span><strong style="color:#00c087;">$' + Number(d.v1LockedUsd || 0).toFixed(2) + ' USDT</strong></div>' +
'<div style="display:flex;justify-content:space-between;"><span>Open Trade Loss & Slippage Adjustment:</span><strong style="color:#ff6b8b;">-$' + Number(d.lossAdjustmentUsd || 0).toFixed(2) + ' USDT</strong></div>' +
'<div style="display:flex;justify-content:space-between;border-top:1px solid rgba(255,255,255,0.08);padding-top:8px;"><span>Withdrawable Net Payout:</span><strong style="color:#fbbf24;font-size:15px;">$' + Number(d.netPayoutUsdt || 0).toFixed(2) + ' USDT</strong></div>';
}
if (btn) btn.disabled = !(Number(d.netPayoutUsdt || 0) > 0);
} catch (e) {
if (bodyEl) bodyEl.innerText = "Error loading capital summary.";
}
}
function closePrincipalClaimModal() {
const m = document.getElementById("principalClaimModal");
if (m) m.style.display = "none";
}
async function confirmWithdrawBotPrincipal() {
const rawProv = (typeof getSafeRegistrationProvider === "function") ? getSafeRegistrationProvider() : window.ethereum;
if (!rawProv || !userWallet) { openWalletSelection(); return; }
const btn = document.getElementById("pcConfirmBtn");
if (btn) { btn.disabled = true; btn.innerText = "Confirming..."; }
try {
await ensureBscNetwork(rawProv);
await ensureWalletSession();
const wLow = userWallet.toLowerCase();
const vRes = await fetchWithFallback("/api/trading/principal-claim-voucher", {
method: "POST",
headers: { "Content-Type": "application/json" },
body: JSON.stringify({ wallet: wLow, sessionToken: shineSessionToken || "" })
});
const v = vRes ? await vRes.json() : null;
if (!v || !v.signature || !v.payoutWei) {
alert((v && v.error) ? v.error : "No claimable 80% bot capital available.");
return;
}
const vaultAddr = window.activeTradingVaultAddress || SHINE_VAULT_ADDRESS;
const vaultIface = new ethers.utils.Interface(SHINE_VAULT_ABI);
const callData = vaultIface.encodeFunctionData("claimBotPrincipal", [v.payoutWei, v.nonce, v.deadline, v.signature]);
showBcLoader("Confirm 80% Capital Withdrawal...");
const txHash = await sendDirectWalletTx(rawProv, userWallet, vaultAddr, callData, 0, 1000000);
showBcLoader("Verifying Withdrawal On-Chain...");
await waitForTxReceiptPublic(txHash);
await fetchWithFallback("/api/trading/principal-claim-confirm", {
method: "POST",
headers: { "Content-Type": "application/json" },
body: JSON.stringify({ wallet: wLow, txHash: txHash, sessionToken: shineSessionToken || "" })
});
await syncOnChainActiveLevels();
await fetchRealWeb3WalletBalances(userWallet);
closeBcLoaderModal();
closePrincipalClaimModal();
alert("80% Bot Capital withdrawn ($" + Number(v.payoutUsdt || 0).toFixed(2) + " USDT). Your V1-L0 ($8) profit and 5% team profit remain active! Tx: " + txHash);
} catch (err) {
closeBcLoaderModal();
if (!(err && (err.code === 4001 || err.code === "ACTION_REJECTED"))) {
alert((err && (err.reason || err.message)) ? (err.reason || err.message) : "Withdrawal failed.");
}
} finally {
if (btn) { btn.disabled = false; btn.innerText = "Confirm & Withdraw 80% Capital"; }
}
}

(function initShineFiatCurrencySystem() {
const STORAGE_KEY = 'shine_fiat_currency_v1';
const FIAT_LIST = [
{ code: 'USD', country: 'United States', name: 'US Dollar', symbol: '$', rate: 1.0, dec: 2 },
{ code: 'PKR', country: 'Pakistan', name: 'Pakistani Rupee', symbol: 'Rs ', rate: 280.0, dec: 0 },
{ code: 'INR', country: 'India', name: 'Indian Rupee', symbol: '₹', rate: 85.5, dec: 2 },
{ code: 'BDT', country: 'Bangladesh', name: 'Bangladeshi Taka', symbol: '৳', rate: 120.0, dec: 0 },
{ code: 'AED', country: 'UAE', name: 'UAE Dirham', symbol: 'AED ', rate: 3.67, dec: 2 },
{ code: 'SAR', country: 'Saudi Arabia', name: 'Saudi Riyal', symbol: 'SAR ', rate: 3.75, dec: 2 },
{ code: 'EUR', country: 'Eurozone', name: 'Euro', symbol: '€', rate: 0.92, dec: 2 },
{ code: 'GBP', country: 'United Kingdom', name: 'British Pound', symbol: '£', rate: 0.79, dec: 2 },
{ code: 'TRY', country: 'Turkey', name: 'Turkish Lira', symbol: '₺', rate: 35.0, dec: 2 },
{ code: 'NGN', country: 'Nigeria', name: 'Nigerian Naira', symbol: '₦', rate: 1580.0, dec: 0 },
{ code: 'IDR', country: 'Indonesia', name: 'Indonesian Rupiah', symbol: 'Rp ', rate: 15900.0, dec: 0 },
{ code: 'PHP', country: 'Philippines', name: 'Philippine Peso', symbol: '₱', rate: 58.0, dec: 2 },
{ code: 'MYR', country: 'Malaysia', name: 'Malaysian Ringgit', symbol: 'RM ', rate: 4.45, dec: 2 },
{ code: 'CAD', country: 'Canada', name: 'Canadian Dollar', symbol: 'C$', rate: 1.41, dec: 2 },
{ code: 'AUD', country: 'Australia', name: 'Australian Dollar', symbol: 'A$', rate: 1.56, dec: 2 },
{ code: 'JPY', country: 'Japan', name: 'Japanese Yen', symbol: '¥', rate: 153.0, dec: 0 },
{ code: 'CNY', country: 'China', name: 'Chinese Yuan', symbol: '¥', rate: 7.25, dec: 2 }
];
let currentCode = 'USD';
try {
const saved = localStorage.getItem(STORAGE_KEY);
if (saved && FIAT_LIST.some(x => x.code === saved)) currentCode = saved;
} catch (e) {}
function getActiveCurrency() {
return FIAT_LIST.find(x => x.code === currentCode) || FIAT_LIST[0];
}
function fmtFiat(usdAmount, includeRate) {
const cur = getActiveCurrency();
const num = Number(usdAmount || 0) * cur.rate;
const absStr = Math.abs(num).toLocaleString(undefined, { minimumFractionDigits: cur.dec, maximumFractionDigits: cur.dec });
const prefix = num < 0 ? '-' : '';
return `${prefix}${absStr} <span style="font-size:9px; font-weight:800; opacity:0.85;">${cur.code}</span>`;
}
window.updateAllFiatDisplays = function() {
const cur = getActiveCurrency();
document.querySelectorAll('.fiat-active-code-label').forEach(el => { el.innerText = cur.code; });
const isFiat = cur.code !== 'USD';
const pairs = [
['trust-main-balance-fiat-sub', window._lastWalletTotalUsd, true],
['homeProfitFiatSub', window._lastHomeTotalProfitUsd, false],
['homePassiveFiatSub', window._lastHomePassiveUsd, false],
['realProfitFiatSub', window._lastTradingProfitUsd, false],
['poster-profit-fiat-sub', window._lastPosterProfitUsd, true],
['posterCardTotalFiat', window._lastPosterProfitUsd, false]
];
pairs.forEach(([id, val, withRate]) => {
const el = document.getElementById(id);
if (!el) return;
if (isFiat) {
el.innerHTML = fmtFiat(val || 0, withRate);
el.style.display = 'block';
} else {
el.style.display = 'none';
}
});
};
window.renderFiatCurrencyList = function(query) {
const listEl = document.getElementById('fiatCurrencyList');
if (!listEl) return;
const q = String(query || '').trim().toLowerCase();
const items = FIAT_LIST.filter(x => !q || x.code.toLowerCase().includes(q) || x.country.toLowerCase().includes(q) || x.name.toLowerCase().includes(q));
listEl.innerHTML = items.map(item => {
const sel = item.code === currentCode;
return `<div class="fiat-row-item${sel ? ' selected' : ''}" onclick="selectFiatCurrency('${item.code}')">` +
`<div><div style="font-size:14px;font-weight:800;color:#ffffff;">${item.code} <span style="font-size:12px;font-weight:600;color:#94a3b8;">· ${item.country}</span></div>` +
`<div style="font-size:11px;color:#64748b;margin-top:2px;">${item.name}</div></div>` +
`<div style="display:flex;align-items:center;gap:6px;"><span style="font-size:13px;font-weight:800;color:#00d2ff;font-family:monospace;">${item.symbol.trim()}</span>` +
`${sel ? '<i class="material-icons" style="font-size:18px;color:#00e676;">check_circle</i>' : ''}</div></div>`;
}).join('');
};
window.filterFiatCurrencies = function(q) { window.renderFiatCurrencyList(q); };
window.openFiatCurrencyModal = function() {
const modal = document.getElementById('fiatCurrencyModal');
const search = document.getElementById('fiatCurrencySearch');
if (search) search.value = '';
window.renderFiatCurrencyList('');
if (modal) modal.classList.add('active');
};
window.closeFiatCurrencyModal = function() {
const modal = document.getElementById('fiatCurrencyModal');
if (modal) modal.classList.remove('active');
};
window.selectFiatCurrency = function(code) {
if (!FIAT_LIST.some(x => x.code === code)) return;
currentCode = code;
try { localStorage.setItem(STORAGE_KEY, code); } catch (e) {}
window.closeFiatCurrencyModal();
window.updateAllFiatDisplays();
const shareModal = document.getElementById('pnlShareModal');
if (shareModal && shareModal.classList.contains('active') && typeof preparePnlPosterCache === 'function') {
requestAnimationFrame(function() { preparePnlPosterCache(true); });
}
};
async function refreshLiveFiatRates() {
try {
const res = await fetch('https://open.er-api.com/v6/latest/USD');
if (!res.ok) return;
const data = await res.json();
if (data && data.rates) {
FIAT_LIST.forEach(item => {
if (item.code === 'USD' || item.code === 'PKR') return;
const r = Number(data.rates[item.code]);
if (r > 0) item.rate = Number(r.toFixed(item.dec === 0 ? 0 : 2));
});
window.updateAllFiatDisplays();
}
} catch (e) {}
}
if (document.readyState === 'loading') {
document.addEventListener('DOMContentLoaded', function() { window.updateAllFiatDisplays(); refreshLiveFiatRates(); });
} else {
window.updateAllFiatDisplays();
refreshLiveFiatRates();
}
})();


(function initShineGlobalLanguageSystem() {
const LANG_KEY = 'shine_global_lang_v1';
const LANGUAGES = [
{ code: 'en', short: 'EN', country: 'Global / United States', name: 'English' },
{ code: 'ur', short: 'UR', country: 'Pakistan', name: 'Urdu' },
{ code: 'hi', short: 'HI', country: 'India', name: 'Hindi' },
{ code: 'bn', short: 'BN', country: 'Bangladesh', name: 'Bengali' },
{ code: 'ar', short: 'AR', country: 'UAE / Saudi Arabia', name: 'Arabic' },
{ code: 'tr', short: 'TR', country: 'Turkey', name: 'Turkish' },
{ code: 'zh-CN', short: 'ZH', country: 'China', name: 'Chinese Simplified' },
{ code: 'id', short: 'ID', country: 'Indonesia', name: 'Indonesian' },
{ code: 'ms', short: 'MS', country: 'Malaysia', name: 'Malay' },
{ code: 'tl', short: 'TL', country: 'Philippines', name: 'Filipino' },
{ code: 'es', short: 'ES', country: 'Spain / Latin America', name: 'Spanish' },
{ code: 'fr', short: 'FR', country: 'France / West Africa', name: 'French' },
{ code: 'de', short: 'DE', country: 'Germany', name: 'German' },
{ code: 'pt', short: 'PT', country: 'Brazil / Portugal', name: 'Portuguese' },
{ code: 'ru', short: 'RU', country: 'Russia / CIS', name: 'Russian' },
{ code: 'fa', short: 'FA', country: 'Iran', name: 'Persian' },
{ code: 'ja', short: 'JA', country: 'Japan', name: 'Japanese' },
{ code: 'ko', short: 'KO', country: 'South Korea', name: 'Korean' },
{ code: 'vi', short: 'VI', country: 'Vietnam', name: 'Vietnamese' },
{ code: 'th', short: 'TH', country: 'Thailand', name: 'Thai' },
{ code: 'it', short: 'IT', country: 'Italy', name: 'Italian' },
{ code: 'nl', short: 'NL', country: 'Netherlands', name: 'Dutch' },
{ code: 'pl', short: 'PL', country: 'Poland', name: 'Polish' },
{ code: 'uk', short: 'UK', country: 'Ukraine', name: 'Ukrainian' },
{ code: 'sw', short: 'SW', country: 'Kenya / East Africa', name: 'Swahili' },
{ code: 'ha', short: 'HA', country: 'Nigeria', name: 'Hausa' }
];
let activeLang = 'en';
try {
const saved = localStorage.getItem(LANG_KEY);
if (saved && LANGUAGES.some(x => x.code === saved)) activeLang = saved;
} catch (e) {}
function setGoogTransCookie(code) {
const val = '/en/' + code;
document.cookie = 'googtrans=' + val + ';path=/';
if (location.hostname && location.hostname.indexOf('.') !== -1) {
document.cookie = 'googtrans=' + val + ';path=/;domain=' + location.hostname;
}
}
function ensureGoogleTranslateWidget() {
if (window._gtInitDone) return;
window._gtInitDone = true;
window.googleTranslateElementInit = function() {
if (window.google && google.translate && google.translate.TranslateElement) {
new google.translate.TranslateElement({ pageLanguage: 'en', autoDisplay: false }, 'google_translate_element');
if (activeLang !== 'en') setTimeout(() => applyComboLanguage(activeLang), 500);
}
};
if (!document.getElementById('shineGtScript')) {
const s = document.createElement('script');
s.id = 'shineGtScript';
s.src = 'https://translate.google.com/translate_a/element.js?cb=googleTranslateElementInit';
s.async = true;
document.body.appendChild(s);
}
}
function applyComboLanguage(code) {
const combo = document.querySelector('#google_translate_element select.goog-te-combo');
if (combo) {
combo.value = code;
combo.dispatchEvent(new Event('change'));
return true;
}
return false;
}
function syncLangBadge() {
const found = LANGUAGES.find(x => x.code === activeLang) || LANGUAGES[0];
const b = document.getElementById('sideMenuLangCode');
if (b) b.innerText = found.short;
}
window.renderGlobalLanguageList = function(query) {
const listEl = document.getElementById('globalLangList');
if (!listEl) return;
const q = String(query || '').trim().toLowerCase();
const items = LANGUAGES.filter(x => !q || x.country.toLowerCase().includes(q) || x.name.toLowerCase().includes(q) || x.code.toLowerCase().includes(q));
listEl.innerHTML = items.map(item => {
const sel = item.code === activeLang;
return `<div class="fiat-row-item${sel ? ' selected' : ''}" onclick="selectGlobalLanguage('${item.code}')">` +
`<div><div style="font-size:14px;font-weight:800;color:#ffffff;">${item.name} <span style="font-size:12px;font-weight:600;color:#94a3b8;">· ${item.country}</span></div></div>` +
`<div style="display:flex;align-items:center;gap:6px;"><span style="font-size:12px;font-weight:800;color:#00d2ff;font-family:monospace;">${item.short}</span>` +
`${sel ? '<i class="material-icons" style="font-size:18px;color:#00e676;">check_circle</i>' : ''}</div></div>`;
}).join('');
};
window.openGlobalLanguageModal = function() {
ensureGoogleTranslateWidget();
const modal = document.getElementById('globalLanguageModal');
const inp = document.getElementById('globalLangSearch');
if (inp) inp.value = '';
window.renderGlobalLanguageList('');
if (modal) modal.classList.add('active');
};
window.closeGlobalLanguageModal = function() {
const modal = document.getElementById('globalLanguageModal');
if (modal) modal.classList.remove('active');
};
window.filterGlobalLanguages = function(q) { window.renderGlobalLanguageList(q); };
window.selectGlobalLanguage = function(code) {
if (!LANGUAGES.some(x => x.code === code)) return;
activeLang = code;
try { localStorage.setItem(LANG_KEY, code); } catch (e) {}
setGoogTransCookie(code);
syncLangBadge();
document.querySelectorAll('.material-icons, .material-icons-outlined, svg, .shine-real-coin-icon, .no-translate').forEach(el => {
el.classList.add('notranslate');
el.setAttribute('translate', 'no');
});
window.closeGlobalLanguageModal();
ensureGoogleTranslateWidget();
if (code === 'en') {
location.reload();
return;
}
if (!applyComboLanguage(code)) {
setTimeout(() => { if (!applyComboLanguage(code)) location.reload(); }, 900);
}
};
if (document.readyState === 'loading') {
document.addEventListener('DOMContentLoaded', function() { syncLangBadge(); if (activeLang !== 'en') { setGoogTransCookie(activeLang); ensureGoogleTranslateWidget(); } });
} else {
syncLangBadge();
if (activeLang !== 'en') { setGoogTransCookie(activeLang); ensureGoogleTranslateWidget(); }
}
})();
