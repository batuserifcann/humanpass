# HumanPass

HumanPass, geleceğin en büyük dijital sorunu olan 'internetteki insanlık kanıtı' problemini çözen blockchain tabanlı bir doğrulama sistemidir.

Yapay zeka agent’ları, botlar ve otomasyon sistemleri internet üzerindeki etkileşimleri giderek daha belirsiz hale getiriyor. Oyunlarda, oylamalarda, ödül sistemlerinde, sosyal uygulamalarda ve topluluk platformlarında artık şu sorunun cevabı kritik hale geliyor:

“Bu işlemi gerçekten bir insan mı yapıyor?”

HumanPass, bu soruya Monad üzerinde çalışan kısa süreli, doğrulanabilir ve yeniden kullanılabilir bir proof sistemiyle cevap verir.

## Kısa Özet

HumanPass, consumer uygulamalar için geliştirilmiş kısa süreli bir proof-of-human session layer’dır.

Kullanıcı bir insan etkileşimi challenge’ı tamamlar, EIP-712 typed signature imzalar ve başarılı doğrulama sonrası Monad üzerinde geçici bir HumanPass proof alır.

Bu proof aktif olduğu sürece farklı uygulamalar sadece `isHuman(address)` çağrısıyla kullanıcının kritik işlemler yapmasına izin verip vermeyeceğini kontrol edebilir.

## Problem

İnternette insan ile yapay zeka arasındaki çizgi giderek bulanıklaşıyor.

AI agent’lar ve botlar:

- Oylamaları manipüle edebilir.
- Ödül kampanyalarını suistimal edebilir.
- Oyunlarda sahte kullanıcı gibi davranabilir.
- Sosyal platformlarda yapay etkileşim oluşturabilir.
- Airdrop, raffle ve event sistemlerinde sahte katılım yaratabilir.
- Toplulukların gerçek kullanıcı sinyalini zayıflatabilir.

Geleneksel çözümler ya çok merkezi, ya çok ağır, ya da kullanıcı gizliliği açısından fazla invazivdir.

HumanPass bu problemi daha hafif bir yaklaşımla ele alır: Kullanıcının kim olduğunu kalıcı olarak kanıtlamaz; sadece belirli bir anda belirli bir işlemi yapan kişinin gerçek bir insan olduğuna dair kısa süreli proof üretir.

## Çözüm

HumanPass, uygulamaların kritik işlemlerden önce aktif bir insanlık proof’u istemesini sağlar.

Örnek korunan işlemler:

- Oy verme
- Ödül claim etme
- Oyuna katılma
- Raffle’a giriş
- Event badge alma
- Airdrop claim etme
- Topluluk aksiyonlarına katılma
- İçerik paylaşma

Uygulama şu soruyu sorar:

“Bu wallet’ın aktif bir HumanPass proof’u var mı?”

Cevap evetse işlem yapılabilir. Cevap hayırsa kullanıcı önce Verify akışına yönlendirilir.

## Neden Monad?

HumanPass’in amacı tek bir uygulama içinde kapalı kalan bir doğrulama sistemi oluşturmak değildir.

Proof Monad üzerinde tutulduğu için:

- Farklı uygulamalar aynı proof’u okuyabilir.
- Proof public olarak doğrulanabilir.
- Consumer app’ler tek backend’e güvenmek zorunda kalmaz.
- EVM uyumluluğu sayesinde Solidity ve mevcut Web3 araçlarıyla kolay entegre edilir.
- Kısa süreli proof modeli hızlı consumer deneyimleri için uygundur.
- Monad üzerindeki contract state’i, farklı uygulamalar için ortak bir doğrulama katmanı haline gelir.

## HumanPass Nasıl Çalışır?

1. Kullanıcı wallet bağlar.
2. Kullanıcı bir insan etkileşimi challenge’ı başlatır.
3. Backend benzersiz `challengeId` ve `nonce` oluşturur.
4. Challenge kısa süreli `expiresAt` değeriyle saklanır.
5. Kullanıcı challenge’ı tamamlar.
6. Kullanıcı EIP-712 typed signature imzalar.
7. Backend challenge cevabını, nonce’u, expiry değerini, wallet adresini ve imzayı doğrular.
8. Doğrulama başarılıysa backend verifier, Monad üzerindeki HumanPass contract’ına proof yazar.
9. Proof kısa süre için aktif kalır.
10. Consumer app’ler `isHuman(address)` ile bu proof’u kontrol eder.

## Teknik Mimari

Metin diyagram:

```text
User
↓
Frontend Challenge
↓
ChallengeId, Nonce, Expiry
↓
EIP-712 Typed Signature
↓
Backend Verifier
↓
HumanPass Contract on Monad
↓
Consumer Apps: Vote, Rewards, Games, Events
```

Bileşenler:

- Frontend: Kullanıcı deneyimi, challenge akışı ve demo sayfaları
- Backend API: Challenge doğrulama, signature verification ve verifier transaction
- HumanPass Contract: On-chain proof state
- TypeScript SDK: Uygulamaların proof kontrolünü kolaylaştıran helper katmanı
- Solidity arayüzü: Başka contract’ların HumanPass’i entegre edebilmesi için `IHumanPass`
- Activity Layer: Contract event’lerinden proof geçmişi

## Akıllı Sözleşme

HumanPass contract’ı şu temel işlevleri sağlar:

- `issueHumanProof(address user, uint256 duration)`
- `isHuman(address user)`
- `getHumanUntil(address user)`
- `revokeHumanProof(address user)`

Proof mantığı: Bir kullanıcının `humanUntil` değeri `block.timestamp` değerinden büyükse, o kullanıcı aktif HumanPass sahibidir.

Örnek:

```solidity
require(humanPass.isHuman(msg.sender), "HumanPass required");
```

## Solidity Arayüzü

HumanPass, başka Monad uygulamaları tarafından kolayca entegre edilebilmesi için minimal bir interface sunar:

```solidity
interface IHumanPass {
    function isHuman(address user) external view returns (bool);
    function getHumanUntil(address user) external view returns (uint256);
}
```

Bu sayede başka bir uygulama HumanPass doğrulaması yapmak için sadece contract çağrısı yapabilir.

## TypeScript SDK

Frontend veya backend uygulamaları HumanPass proof durumunu TypeScript helper ile kontrol edebilir:

```typescript
const result = await requireHuman(userAddress);

if (!result.ok) {
  redirect("/verify");
}

allowProtectedAction();
```

SDK şu işlevleri sağlar:

- `getHumanPassStatus(address)`
- `isHuman(address)`
- `getHumanUntil(address)`
- `requireHuman(address)`

## EIP-712 İmza Akışı

HumanPass düz metin imza yerine EIP-712 typed signature kullanır.

İmza şu bilgilere bağlanır:

- wallet address
- challengeId
- nonce
- issuedAt
- expiresAt
- chainId
- verifyingContract
- purpose

Bu sayede bir kullanıcının imzası başka bir challenge, başka bir chain veya başka bir contract için tekrar kullanılamaz.

## Challenge Güvenliği

HumanPass challenge sistemi MVP seviyesinde ama güvenlik bilinciyle tasarlanmıştır.

Mevcut korumalar:

- Benzersiz challengeId
- Cryptographic nonce
- Süreli challenge expiry
- Attempt limit
- Replay protection
- Server-side validation
- Used challenge kontrolü
- Wallet ve nonce eşleşmesi
- EIP-712 signature verification

Bu yapı, eski challenge cevaplarının tekrar kullanılmasını ve farklı wallet’lar adına proof alınmasını engeller.

## On-chain Aktivite ve Denetim İzi

HumanPass proof üretimleri contract event’leriyle izlenebilir.

Activity sayfası şunları gösterir:

- Proof üretim event’leri
- Revoked proof event’leri
- Transaction hash
- Block number
- Wallet address
- Valid until bilgisi

Bu sayede HumanPass sadece backend içinde çalışan kapalı bir sistem değil, on-chain olarak takip edilebilir bir doğrulama katmanıdır.

## Demo Sayfaları

### `/demo`

Ana sunum sayfasıdır. Problem, çözüm, teknik akış ve canlı demo adımlarını anlatır.

### `/verify`

Kullanıcının HumanPass proof almak için challenge tamamladığı sayfadır.

### `/vote`

HumanPass ile korunan örnek voting uygulamasıdır. Verified olmayan kullanıcı oy veremez.

### `/rewards`

HumanPass ile korunan örnek reward claim uygulamasıdır. Verified olmayan kullanıcı ödül claim edemez.

### `/simulator`

Botların ve AI agent’ların protected action denemelerinin HumanPass tarafından nasıl engellendiğini gösterir.

### `/status`

Bir wallet’ın aktif HumanPass proof durumunu gösterir.

### `/activity`

Monad üzerindeki HumanPass proof event’lerini gösterir.

### `/developers`

HumanPass’in başka uygulamalar tarafından nasıl entegre edilebileceğini açıklar.

### `/health`

Demo öncesi RPC, contract, verifier wallet ve network durumunu kontrol eder.

## Korumalı Consumer Demo’ları

HumanPass’in kendisi bir voting veya reward uygulaması değildir. Voting ve Rewards sadece örnek consumer app’lerdir.

Bu örneklerin amacı şunu göstermektir:

Aynı HumanPass proof’u farklı uygulamalarda kullanılabilir.

Örneğin:

- Vote app: Oy vermeden önce `isHuman(address)` kontrol eder.
- Rewards app: Ödül claim etmeden önce `isHuman(address)` kontrol eder.

## Operasyonel Güvenlik

MVP’de şu operasyonel güvenlik katmanları bulunur:

- In-memory rate limiting
- Wallet bazlı request limitleri
- IP bazlı request limitleri
- Expired challenge cleanup
- Used challenge cleanup
- Verifier wallet gas kontrolü
- RPC ve contract health check
- Wrong network detection
- Monad Testnet switch UX

Production ortamında in-memory state yerine Redis veya database kullanılmalıdır.

## Kurulum

```bash
npm install
```

## Ortam Değişkenleri

`.env.example` dosyasını kopyalayın:

```bash
cp .env.example .env.local
cp .env.example .env
```

Gerekli değerler:

```env
NEXT_PUBLIC_WALLETCONNECT_PROJECT_ID=
NEXT_PUBLIC_MONAD_CHAIN_ID=10143
NEXT_PUBLIC_MONAD_RPC_URL=https://testnet-rpc.monad.xyz

MONAD_RPC_URL=https://testnet-rpc.monad.xyz
NEXT_PUBLIC_HUMANPASS_CONTRACT_ADDRESS=
NEXT_PUBLIC_HUMANPASS_DEPLOY_BLOCK=

VERIFIER_PRIVATE_KEY=
HUMANPASS_DEFAULT_DURATION_SECONDS=600
HUMANPASS_MAX_DURATION_SECONDS=900
```

Private key asla paylaşılmamalıdır. `VERIFIER_PRIVATE_KEY` sadece testnet verifier wallet için kullanılmalıdır.

## Sözleşme Deploy

```bash
npm run compile:contracts
npm run deploy:monad
```

Deploy sonucunda çıkan contract address şu değişkene eklenmelidir:

```env
NEXT_PUBLIC_HUMANPASS_CONTRACT_ADDRESS=0x...
```

Deploy block değeri varsa şuraya eklenebilir:

```env
NEXT_PUBLIC_HUMANPASS_DEPLOY_BLOCK=...
```

## Lokal Çalıştırma

```bash
npm run dev
```

Uygulama açıldıktan sonra:

```text
http://localhost:3000
```

veya port doluysa Next.js’in verdiği alternatif port kullanılabilir.

## Testler

```bash
npm run lint
npm run typecheck
npm run test
npm run test:api
npm run test:contracts
npm run build
```
