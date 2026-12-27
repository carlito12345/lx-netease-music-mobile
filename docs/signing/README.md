# Official signing certificate

[Public certificate](LX-Music-signing-certificate.pem) (X.509 PEM only), SHA-256 digest of DER:

`fac61745dc0903786fb9ede62a962b399f7348f0bb6f899b8332667591033b9c`

The key for this certificate is not in this repository. Official builds must use the existing secure formal signing workflow and verify the installed package's certificate. All local developer builds may instead use their own debug or release key; different signers cannot overwrite an existing installation of the same application ID. Do not export or share the private keystore.
