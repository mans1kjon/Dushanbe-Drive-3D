// Asphalt material adapted from the original kiwidevai archive's packed aggregate map.
// The source G/A/B channels are repacked into lightweight albedo, roughness and bump maps.
// Base scan: Poly Haven Asphalt 02 (CC0); see ASSET-CREDITS.md.
export function createAsphaltMaterial(THREE, { repeatX = 1, repeatY = 1, worldScale = 0.2 } = {}) {
  const loader = new THREE.TextureLoader();
  const albedo = loader.load('data:image/webp;base64,UklGRrABAABXRUJQVlA4IKQBAACwGACdASoAAQABPmEwlEikIqGkIChIgAwJaW66YGkq/neACc+aGiPrr/W8fLULXR65qTib/+J/sc76LBgHfYcWAAPIyNOh8VoUE9vtmVTJI1b7aj181MNrTfvkLAXpPPJltoQxf1+H5GjwES8HQ/dKXMMwal8ZBPYT1Q+kf87NP3hhrfRkBlwwbSYUD4daeYxoKC3H32Tg+S/naA3hrWR6+6ndTzRdr6X7D/anZSM8S/ai5EEmOZFMpNoaAbA2WP03yCaWUkSfP0+oj6jYAAD+9hPHcbEAfxiBE2TqZu3BdB1SEHFhla/uhGbSgg23rELI6TbJ7RnqInttYaEHLGO6d4C2lsB0bPODIfCegxPvicZrd//TRcJRFrRN9if5IXgAlXHjUKSYj6M4cHv7hD4h0koVus4eGlPwW5RhJGVdyZeaJnDUWtcsbibic65Nvx1JjISEl7ZZJCwkj7RqJ4oN8kZrKcIFg0+NS3I0PMtnXUunAv4MeDZQP0RmHmrlNvuoZx+APc52eKCMM5vmM856dUIt3jq3LUzohLtseQngCrAAAAA=');
  const roughnessMap = loader.load('data:image/webp;base64,UklGRv4AAABXRUJQVlA4IPIAAADQEwCdASoAAQABPmEwlkikIqIiICgAgAwJaW7e6s5so/sATkgb8bxcnIe+2TkV9dquBub2KUrb3E32yciysJdpUFI3zg32HmeiFucpxCYdccnC8ajgp9CKbqbuU2ii4f/wP3oaeTJTu4ujHhmvkIipPmiAouWKh9oT/IiIh915erQT0U7pUWNOJXilRcsLzIjDmCJlOGwjCVAeUpQT4F32yYlOvm9IAAD++DLs0ETMaLkL/Pd3b+ADz5ImfpbSMsEEjkYDXLguA5lcuaUGJ5lFav6ZPp8T67rNnJDgbT/Rkjcx4dGC4rkiZVFvdq6fGKAAAA==');
  const bumpMap = loader.load('data:image/webp;base64,UklGRsgDAABXRUJQVlA4ILwDAADwMQCdASoAAQABPmEwlEekIySnInNpwOAMCWlucsYuXFLA/8/1jw+CGqqXD9TRcrdyRwzP7SmX316v/fZLZ6BJpgR5vjTzcxkfIXVPxzsILdT/TckFyzOVuDzbVmoqB9APSO/DL7/N669d6sg2ZcI3gy3JYPiblnqCd22DKcGJB7qVbfZnj9+kkiOGGYma2mCdevTst5TtyoKmTQQ6LljS6iCZngAJO/pTHKQ8UF3Kf9Do1SJ1aBcqaW6rpFNVgTnh2VHtEczxC3PeiEPfxz1Kuc87n8IZTtFBb+tzNX4nx7u1m0ADb/BvmHTTClnZFIPpaFRVzmau7WrAY52twFprrNaX6eM7nzCbil9i/VlXlUAq/l6DlLIsIo13PRmVclWOyFAnZiAjRbMWKxvgbqDmzpVXjjkyxHGlmsezi3CKhmeNb40az/KJiRcSqwjLm3CaEplMz5CJ6/GfEYIiBjYECvb1tjzmfK/EXjQgaKwh9B9Tf8EuxdsA4CmvPYNDX0kSsauYbKglJM0sCdSdWK15fa10KNfiwIAA/rzQ8ZPRcQIl/j38GtlVB90RccTnQxiHySXqQ0bh91vgkKWyl8yww1CqVjMpGqkZIl1O8H6Fp/VWN1G1qWesmbfE1EglnauvNgwrR+ezlNnYtyDEPmctz0xZL5FwRqLwtxWhRJ/AgPQTlVImTmMfIlxmDd16DLpQAARsbGx9SOTdDN9AhX5c/LQhAQAv9VHld9wUwvrhUmINABDU/jgZ6FM1xIIdN4097gLqE7HTtBBRqmwIu6PbQY0KXdAbCTTkmey15dmVpvUQA9CZ06E3/6o3QiW5ajheQgmdhxmlKRJjMh6uy39RqY40Bb0+1UWiTOKx11W3pj6kRzamNOEfnplN7WJsMInR7/w0JcZ8emv0DIjG62FwtnKb5Qus87TFnjD7Rl2zhDOU4jLbOyxjcAW+KsEd2bfv3mTuV0e4upX4T9WdPPV0LnlaiVsdSwKbmPxQ4/McfV5kqbcPrRMTtqi4AU1IumKj07IqPXqfCfq/uVEZB/PYmKvWT7SfsZtHpHFe9oalwqvJ4qKoKBAahWodDrICtLZtk0XZZxdPGVkt7OTlmzRFlOEGlGeXJ01XrsRSvUWxqqlSfZ505qNnbiBJUmVNs0/cF8giSJkdIJjxEtRycOyqzhyUni7hK7OV2YBCLrsmOtqQAP30M9arbquHOKUsUrV1vCwpVRg0ZZqkqzD1COjjOIULruSYI+CeOeaayuItU2mXyiS56yw5ntsAAA==');
  for (const texture of [albedo, roughnessMap, bumpMap]) {
    texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
    texture.repeat.set(repeatX, repeatY);
    texture.anisotropy = 4;
    texture.generateMipmaps = true;
    texture.minFilter = THREE.LinearMipmapLinearFilter;
  }
  albedo.colorSpace = THREE.SRGBColorSpace;

  const material = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: albedo,
    roughnessMap,
    bumpMap,
    roughness: 0.92,
    metalness: 0.015,
    bumpScale: 0.004 / Math.max(0.05, worldScale)
  });
  material.name = 'Original archive aggregate asphalt · Three.js PBR';
  material.userData.archiveDerivedAsphalt = true;
  material.userData.sourcePackedChannels = { albedo: 'G', roughness: 'A', bump: 'B' };
  return material;
}
