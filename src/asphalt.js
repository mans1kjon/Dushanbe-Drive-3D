// Asphalt 02 material decoded from the kiwidevai source archive.
// Original scan: Rob Tuytel / Poly Haven, CC0. See ASSET-CREDITS.md.
export function createAsphaltMaterial(THREE, { repeatX = 1, repeatY = 1, worldScale = 0.2 } = {}) {
  const loader = new THREE.TextureLoader();
  const albedo = loader.load('data:image/webp;base64,UklGRvYAAABXRUJQVlA4IOoAAACQEgCdASoAAQABPqlUp08mJKOiICgAwBUJaW7eOpEnQfoAE9gHvtk5D33F53oJrVGda8XJ1zDv3YHMBlEa5YYPQ1uhWoxW7jw+9xNLBNKjhZOi4Ie45PBQTs6vHQUItZF0+ntlM92o07ZLtqJ+iYTfbJyHxPQLr6SG3Nr54Qjtrp7sDW/gqIP3lM4Jvts0KoF++PTj+Xc98mDjPJiAAP7xCUZdIyw5xytVGOCMbXThpzQK2NXSswxKT88UpG/sNpMwCbdMz7QANCEChsZM85KScFpBUg83JuHwL4VwZiA+ABfYYa6MpchAAAA=');
  albedo.colorSpace = THREE.SRGBColorSpace;
  albedo.wrapS = albedo.wrapT = THREE.RepeatWrapping;
  albedo.repeat.set(repeatX, repeatY);
  albedo.anisotropy = 4;
  albedo.generateMipmaps = true;
  albedo.minFilter = THREE.LinearMipmapLinearFilter;

  const roughnessMap = loader.load('data:image/webp;base64,UklGRiADAABXRUJQVlA4IBQDAABwIACdASoAAQABPqlUoU2/pKcjJDPpi/AVCWluu71ObKOPisgPkderduIpwIhetZBAqR/8nuGKNqK6NKfrD4emyR/a/GOxRikaAgtOXKfEuGSxwrwi1cLYERl1shpXxUF6ER+5ByGKQPcocjCLo0Tx0ALO8KP70AbqsrgMJba/fCIyjbEHwYZnL8/CNnSWGrvFwvAbdJnuXLCZoix8l1AqUZZRVgYkQBFHoFjUFiuXApt6BF/Az3kqmjr7fYa6SOGUpBRJqyDnbxupzm0HwBDlP9iGB87ZVfoqPJti0mDHeluklOg59cbxTMQLfZCusEW6a5iiu+7wJ3iw3lCWsWxCQb7o2QI8p05Od5UAAP7u9OtQdbt0q4cMzYmS+o0c5ZAcf3Tq2wvu6s5dy2CpVfHiuKb/k2FDOLqySFvpVn/sR9EGS91omYpMY91A85lV4eCItroh1htiRzBq2GtJxC+cm7GNBsU2qD6N1bZSESIuQm/57TN9yd+k0ZenB7XItGbScCm2ones1Sas1Ff/SnLYZCwVhIzC4KJt+B3CuNWmIWm6QDirYCi5gB2ZPg3/PlFRlRt+cRBMVGPuDV7h1VvktZkUC/8q/GUWw9NbW8QngBd1YmBcchBfBOfFdLogigr1W3ZLWge+zvXAQU3C2S8oEdRPLPnulaHe7lazBcmgvxH3SuH1pF96Tz+YBLS+IQvAb47NPhrcV/3YX22zPwT22ACAZh/ERRbL9BE0BlhZnky+zEnNbwegt9Q6d4P6VxZKDYzOgoyBbH4fm3Phvgz3rpTWofu1ROzZDTRq6uKjLZny/XA1MGayAoZEGyxqchJ8wkhThqiGxC1LDKq4lforSY2ZaRQJz9h7CJsPILOkmjHJuugt//wZH00hxkevo5DZZfQhr7EwJ5rWoaXDyYEKZ/9TvGfkDAqGFRkjASlM20GIgbHRgGOMKqaG7WxAtGx6uIA8seetbPuviLOPGNQ8BS4ej00FKRPP9KyvS5S9awUuy1o+XwlOi5D1EaF/uPApGopqJawC09w6W/mv+RMbPQgAAA==');
  roughnessMap.wrapS = roughnessMap.wrapT = THREE.RepeatWrapping;
  roughnessMap.repeat.set(repeatX, repeatY);
  roughnessMap.anisotropy = 4;
  roughnessMap.generateMipmaps = true;
  roughnessMap.minFilter = THREE.LinearMipmapLinearFilter;

  const material = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: albedo,
    roughnessMap,
    bumpMap: roughnessMap,
    roughness: 0.96,
    metalness: 0.015,
    bumpScale: 0.012 / Math.max(0.05, worldScale)
  });
  material.name = 'Poly Haven Asphalt 02 · archive-derived';
  material.userData.archiveDerivedAsphalt = true;
  return material;
}
