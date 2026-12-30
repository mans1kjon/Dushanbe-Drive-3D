import * as THREE from 'three';

// Decoded from the archive's Asphalt 02 packed texture (Poly Haven, CC0).
// Optimized 256px WebP maps are embedded so the Android build needs no extra fetch.
const ALBEDO = 'data:image/webp;base64,UklGRvYAAABXRUJQVlA4IOoAAACQEgCdASoAAQABPqlUp08mJKOiICgAwBUJaW7eOpEnQfoAE9gHvtk5D33F53oJrVGda8XJ1zDv3YHMBlEa5YYPQ1uhWoxW7jw+9xNLBNKjhZOi4Ie45PBQTs6vHQUItZF0+ntlM92o07ZLtqJ+iYTfbJyHxPQLr6SG3Nr54Qjtrp7sDW/gqIP3lM4Jvts0KoF++PTj+Xc98mDjPJiAAP7xCUZdIyw5xytVGOCMbXThpzQK2NXSswxKT88UpG/sNpMwCbdMz7QANCEChsZM85KScFpBUg83JuHwL4VwZiA+ABfYYa6MpchAAAA=';
const ROUGHNESS = 'data:image/webp;base64,UklGRiADAABXRUJQVlA4IBQDAABwIACdASoAAQABPqlUoU2/pKcjJDPpi/AVCWluu71ObKOPisgPkderduIpwIhetZBAqR/8nuGKNqK6NKfrD4emyR/a/GOxRikaAgtOXKfEuGSxwrwi1cLYERl1shpXxUF6ER+5ByGKQPcocjCLo0Tx0ALO8KP70AbqsrgMJba/fCIyjbEHwYZnL8/CNnSWGrvFwvAbdJnuXLCZoix8l1AqUZZRVgYkQBFHoFjUFiuXApt6BF/Az3kqmjr7fYa6SOGUpBRJqyDnbxupzm0HwBDlP9iGB87ZVfoqPJti0mDHeluklOg59cbxTMQLfZCusEW6a5iiu+7wJ3iw3lCWsWxCQb7o2QI8p05Od5UAAP7u9OtQdbt0q4cMzYmS+o0c5ZAcf3Tq2wvu6s5dy2CpVfHiuKb/k2FDOLqySFvpVn/sR9EGS91omYpMY91A85lV4eCItroh1htiRzBq2GtJxC+cm7GNBsU2qD6N1bZSESIuQm/57TN9yd+k0ZenB7XItGbScCm2ones1Sas1Ff/SnLYZCwVhIzC4KJt+B3CuNWmIWm6QDirYCi5gB2ZPg3/PlFRlRt+cRBMVGPuDV7h1VvktZkUC/8q/GUWw9NbW8QngBd1YmBcchBfBOfFdLogigr1W3ZLWge+zvXAQU3C2S8oEdRPLPnulaHe7lazBcmgvxH3SuH1pF96Tz+YBLS+IQvAb47NPhrcV/3YX22zPwT22ACAZh/ERRbL9BE0BlhZnky+zEnNbwegt9Q6d4P6VxZKDYzOgoyBbH4fm3Phvgz3rpTWofu1ROzZDTRq6uKjLZny/XA1MGayAoZEGyxqchJ8wkhThqiGxC1LDKq4lforSY2ZaRQJz9h7CJsPILOkmjHJuugt//wZH00hxkevo5DZZfQhr7EwJ5rWoaXDyYEKZ/9TvGfkDAqGFRkjASlM20GIgbHRgGOMKqaG7WxAtGx6uIA8seetbPuviLOPGNQ8BS4ej00FKRPP9KyvS5S9awUuy1o+XwlOi5D1EaF/uPApGopqJawC09w6W/mv+RMbPQgAAA==';

export function createAsphaltMaterial(repeatX = 2, repeatY = 24) {
  const loader = new THREE.TextureLoader();
  const map = loader.load(ALBEDO);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(repeatX, repeatY);
  map.anisotropy = 4;

  const roughnessMap = loader.load(ROUGHNESS);
  roughnessMap.wrapS = roughnessMap.wrapT = THREE.RepeatWrapping;
  roughnessMap.repeat.set(repeatX, repeatY);
  roughnessMap.anisotropy = 4;

  return new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map,
    roughnessMap,
    roughness: 0.96,
    metalness: 0.015
  });
}
