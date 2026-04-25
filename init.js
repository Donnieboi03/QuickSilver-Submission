import { generateEntitySecret } from '@circle-fin/developer-controlled-wallets';
generateEntitySecret();

const secrets = generateEntitySecret();
console.log(secrets);
