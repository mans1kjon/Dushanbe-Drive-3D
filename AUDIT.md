# Dushanbe Drive 3D: технический аудит

Дата: 27.12.2026. Базовый коммит: 44a95e9.

## 1. Причина пустой сцены
Функция `animate()` вызывала `requestAnimationFrame(animate)` только изнутри себя. Первого запуска не было, поэтому `renderer.render()` не выполнялся. HTML-интерфейс отображался на голубом фоне контейнера `#game`.

Исправление: `requestAnimationFrame(animate)` в конце `src/main.js`.

## 2. Результат проверки компонентов
| Компонент | Результат |
|---|---|
| Three.js | Сборка проходит, версия из диапазона ^0.170.0 |
| WebGL | Добавлено сообщение на случай, если контекст не создаётся |
| Камера | Начальная позиция верна; исправлено отставание на скорости |
| Renderer и canvas | Canvas добавляется в `#game` и занимает весь экран |
| CSS | Изменения не потребовались, интерфейс лежит поверх canvas |
| Игровой цикл | Не запускался; исправлен |

## 3. Остальные исправления (только src/main.js)
- dt первого кадра не может быть отрицательным.
- Машина поворачивалась зеркально относительно направления движения.
- Дорога заканчивалась примерно через 8 с полного газа: бульвар зациклен.
- Счёт всегда оставался равным 0 из-за округления вниз на каждом кадре.
- Добавлена кнопка D / R: на телефоне не было заднего хода.
- Переключение D / R обнуляет скорость; сброс возвращает режим D и камеру.
- Отпускание одной стрелки больше не сбрасывает поворот другой.
- Тени следуют за машиной; HQ / FPS отключает и включает тени.
- Увеличена яркость фар.
- Статичный город объединён по материалам: 142 draw calls и 73 708 треугольников в замере на старте.

## 4. Проверено
- Сборка `npm run build`.
- Headless Chromium с программным WebGL, экран 390×780, эмуляция касаний.
- Пустая сцена воспроизведена до исправления; после него видны город, дорога и машина.
- Газ, газ + вправо, тормоз, D / R, пауза, сброс, долгая поездка.
- Кнопки камеры, фар и HQ / FPS нажимались; эффект каждой отдельно не измерялся.

## 5. Не проверено
- Реальный Android-телефон и FPS на нём.
- Деплой на GitHub Pages.
- Горизонтальная ориентация.
- Стрелка «влево» отдельно.

## 6. Осталось сделать
1. Убрать башню с проезжей части: машина проезжает сквозь неё.
2. Доработать столкновения: сейчас только упрощённые с трафиком и ограничение по краям дороги.
3. Добавить текст на таблички у въезда.
4. Осветлить машину.
5. Сгладить возможный скачок окружения при зацикливании.
6. Скрывать подсказку о клавиатуре на телефоне.
7. Добавить package-lock.json в репозиторий.
8. Добавить повороты, перекрёстки, миссии, звук.

## 8. Геопривязка крупных ориентиров Душанбе (30.12.2026)

Проверка выполнена по текущим `src/city-data.js` и `src/city.js`.

- В дорожном наборе есть 110 линий, в наборе зданий — 403 полигона.
- Национальная библиотека сейчас размещена в `(-218.1, 95.4)`. Ближайший сегмент улицы Теҳрон проходит примерно в 36.5 м. Ближайший центр полигона здания — примерно в 134.9 м. Поэтому координату нельзя считать подтверждённой посадкой на реальный контур.
- Для Дворца Нации предварительная точка из географической привязки к площади Дусти — около `(-647, 448)`. В имеющихся данных ближайшая дорога находится примерно в 161.1 м, а ближайшие полигоны — небольшие здания на расстоянии 17.8–40.3 м. Это не подтверждает, что исходная OSM-геометрия дворца присутствует в текущем срезе.
- Отдельная группа полигонов около `(430…468, -508…-473)`, ранее ошибочно рассматривавшаяся как возможный дворцовый комплекс, не совпадает с расчётной географической точкой дворца и не должна использоваться как его контур.

### Вывод и блокирующая задача

Текущий срез карты недостаточен для безопасной установки Дворца Нации и проверки библиотеки. Не добавлять дворец по приблизительной точке и не удалять соседние полигоны по одному лишь расстоянию.

Следующий технический этап: получить исходные OSM-геометрии зданий и дорог для центрального района, сохранить исходные lat/lon либо параметры проекции в данных, затем преобразовать все ориентиры одной общей функцией. После этого выполнить проверку пересечений и только затем заменить упрощённые корпуса детализированными моделями.


## 9. Перепроверка контура Национальной библиотеки (30.12.2026)

Ранее рассматривался полигон зданий №21 (42 вершины, около 155 × 77 м) как возможный контур Национальной библиотеки. Проверка геометрии показала площадь около 6,825 м² и периметр около 458 м, что не совпадает с опубликованными для OSM-объекта библиотеки оценками площади около 10,000 м² и периметра 555 м. Главное — положение этого полигона не согласуется с географической привязкой библиотеки относительно площади Дусти. Поэтому гипотеза отвергнута: полигон №21 не исключать из общего слоя и не заменять им контур библиотеки.

Подтверждённая географическая связка:
- площадь Дусти: около 38.57389, 68.78528;
- Национальная библиотека: около 38.57319, 68.78365;
- разница соответствует примерно 140 м к западу и 80 м к югу от якоря площади Дусти, что согласуется с текущей сценовой точкой библиотеки `(-218.1, 95.4)` относительно civic anchor `(-76.6, 179.9)`.

Поэтому код возвращён к исходному положению библиотеки `(-218.1, 95.4)`, а обычная геометрия зданий восстановлена без исключений. Точный контур библиотеки в текущем сокращённом `city-data.js` пока не найден. Нужен полный OSM way 528417503 с его координатами, чтобы проверить посадку по контуру; не подменять его похожим по размерам соседним зданием.


## 10. Дворец Нации — подтверждение источника и границ (30.12.2026)

Проверена карточка объекта Palace of Nations в OpenStreetMap:
- OSM way: `520892164`, версия 8; имя `Қасри Миллат`, `name:ru=Дворец нации`.
- Теги объекта: `building=yes`, `building:levels=3`, `castle_type=palace`, `historic=castle`, `tourism=attraction`.
- Карточка Mapcarta даёт координату объекта около `38.5763, 68.77873`; объект расположен к северу от площади Дусти, к западу от парка Рӯдаки и к востоку от реки Варзоб.
- Страница OSM подтверждает, что контур состоит из 69 узлов. Первые проверенные узлы границы: `38.5764533, 68.7783205`, `38.5764335, 68.7783221`, `38.5764156, 68.7782681`, `38.5763828, 68.7782271`, `38.5763403, 68.7782053`, `38.5762945, 68.7782060`, `38.5762524, 68.7782291`.
- Ссылки для повторной проверки: https://www.openstreetmap.org/way/520892164 и https://mapcarta.com/W520892164.

### Статус геометрии

Получены подтверждённые сведения об объекте и начальная часть списка граничных узлов, но полный массив координат всех 69 узлов пока не извлечён. Это ещё не готовый полигон. Модель `src/landmarks/palace-of-nations.js` остаётся отдельным архитектурным прототипом и не подключается к `city.js`, пока не восстановлены полный контур, общая проекция и проверка пересечений. Не размещать модель по одному центру Mapcarta и не заменять соседние здания догадкой.

### Проверка ветки

GitHub Actions для коммита `26710e55501f0e0cf41c9ac3d9137d9bdbde0e2d` завершился со статусом `success`. Pull Request #7 остаётся открытым draft; GitHub сообщает `mergeable=true`. Изменения в `main` не вносились.


### Получение полного контура — воспроизводимый запрос

Для выгрузки геометрии way `520892164` в Overpass Turbo использовать:

```overpass
[out:json][timeout:60];
way(520892164);
out geom;
```

В результате должен присутствовать массив `elements[].geometry[]` с парами `lat` / `lon`. Проверять, что выбран именно way `520892164`, а число вершин соответствует странице OSM (69). Экспорт не следует заменять центральной точкой объекта или bounding box.

При попытке получить JSON напрямую через несколько публичных Overpass API endpoints в текущем инструментальном окружении серверные ответы не были доступны. Поэтому координаты не синтезировались, модель не перемещалась, существующие здания не удалялись. Следующий безопасный шаг после получения ответа — сверить все 69 точек, замкнутость кольца, площадь и периметр; затем сопоставить контур с дорогами и зданиями в единой проекции.


## 11. Получены полные OSM-контуры и подключены ориентиры (30.12.2026)

Блокирующая задача из разделов 8–10 закрыта в части получения исходной геометрии и посадки двух моделей.

- Overpass API вернул полные замкнутые геометрии: Дворец Нации — way `520892164`, 69 координат; Национальная библиотека — way `528417503`, 43 координаты.
- Исходные WGS84 lat/lon сохранены в `src/landmarks/osm-landmark-geometry.js`; указаны OpenStreetMap contributors и ODbL 1.0.
- Общая локальная проекция привязана к якорю площади Дусти (38.57389, 68.78528) и сценовой точке (-76.6, 179.9): +X на восток, +Z на север.
- Для каждого ориентира сценовый центр вычисляется из центроида его реального OSM-полигона; под моделью отображается ShapeGeometry по исходной границе.
- Национальная библиотека подключена по way 528417503; масштаб модели приведён к габариту контура, вход ориентирован на юг.
- Дворец Нации подключён по way 520892164; модель ориентирована длинной осью север–юг, парадный вход обращён на восток к парку Рӯдаки.

Важно: OSM-контуры теперь точные, но архитектурные модели библиотеки и дворца остаются визуальными реконструкциями, а не фотограмметрическими копиями. Реальную визуальную посадку и отсутствие пересечений нужно подтвердить в браузере и на Android. Не заявлять об успешном игровом визуальном тесте до такой проверки.

### CI

Коммит с геометрией: `e04e5c1813a9f4487677c4ef908b1ff3e20ca076`.
Коммит с подключением моделей: `ebf7ea5234c137a56572157b74f2fd7656713e4d`.
GitHub Actions run #59 для последнего коммита запущен; результат сборки и повторной выгрузки Overpass-геометрии ожидается.


### Геометрическая сверка габаритов (30.12.2026)

Численно перепроверены закрытые кольца в `osm-landmark-geometry.js` после проекции вокруг якоря Дусти:

| Объект | Узлов в кольце | Габарит по X | Габарит по Z | Площадь проекции |
|---|---:|---:|---:|---:|
| Национальная библиотека | 43 | 154.9 м | 77.3 м | ≈ 6,821 м² |
| Дворец Нации | 69 | 91.6 м | 135.1 м | ≈ 8,066 м² |

Проверено, что оба кольца замкнуты (первая и последняя координаты совпадают). Значения рассчитаны из координат OSM в локальной метрической проекции; это геометрические показатели загруженных way, не кадастровые площади.

После этой сверки скорректирован масштаб моделей с учётом поворота Дворца на 90°: библиотека `(.93, 1, .75)`, дворец `(1.05, 1, 1.22)`. Это приближает габариты архитектурных моделей к реальным контурам и предотвращает прежнее чрезмерное растяжение дворца вдоль север–юг. Следует всё ещё подтвердить визуально в браузере: контур и габаритная посадка проверены численно, но фасадные детали и точные отступы требуют визуального осмотра.


## 12. Исправлена геопривязка памятника Рӯдаки в парке (30.12.2026)

Повторная сверка показала, что прежняя сценовая точка компактной группы парка `(-76, 350)` не соответствовала реальному расположению парка: она была смещена на восток относительно опубликованной координаты.

Для монументальной композиции Рӯдаки использована опубликованная координата парка/объекта из туристической карты: 38.5763528, 68.7836056. При той же локальной проекции, что и для площади Дусти (38.57389, 68.78528; сценовая привязка -76.6, 179.9), получена точка примерно `(-222.3, 454.1)`. Группа перенесена туда без изменения размеров и геометрии модели.

Ограничение: это привязка композиции к опубликованной координате, а не импорт точного OSM-полигона всего парка. Контур парка, его дорожки и озеленение требуют отдельной выгрузки и проверки. Визуальная проверка после переноса ещё не выполнена.


## 13. OSM-контур парка Рӯдаки отклонён для прямой посадки (30.12.2026)

GitHub Actions run `52682903749` успешно выполнил сборку и получил полный OSM way `520892162` (17 координат, замкнутое кольцо). Полученный контур был независимо рассчитан в локальной метрической проекции вокруг якоря площади Дусти:

- габариты: примерно 811 м по X × 644 м по Z;
- площадь по координатам: примерно 365 400 м² (36,5 га);
- центр полигона: примерно (-336,6; 233,4) в локальной сценовой системе.

Эта геометрия не согласуется с опубликованной площадью сада Рӯдаки около 8 га в туристическом материале Министерства иностранных дел Таджикистана (раздел Parks, стр. 41): https://www.mfa.tj/uploads/main/2021/06/Tajikistan.pdf. Дополнительная карточка объекта OSM way 520892162 также показывает существенно завышенную площадь: https://tj.geoview.info/bogi_ustod_rudaki%2C520892162w. Следовательно, идентификатор объекта указывает на парк, но текущая геометрия way не является пригодным точным контуром 8-гектарного сада.

**Решение для игры:** не проецировать этот полигон в `city.js`, не создавать по нему газоны/коллизии и не удалять/перекрывать существующие кварталы. Оставить компактную группу монумента Рӯдаки привязанной к опубликованной точке. Для полноценной реконструкции парка требуется отдельная проверенная граница (или ручная трассировка по достоверной карте/снимку), затем проверка пересечений с проспектом Рӯдаки, Дворцом Нации и соседними улицами.

Скрипт `scripts/fetch-landmark-geometry.mjs` дополнен расчётом приблизительной площади каждого замкнутого кольца и предупреждением, если way парка превышает 120 000 м². Проверка формы и получение исходных координат остаются успешными; предупреждение не подменяет собой географическую верификацию. Игровая сцена пока не использует ошибочный контур.

Визуальная проверка в браузере/на Android по-прежнему не выполнена. PR #7 остаётся открытым draft, `main` не изменён.


## 14. Разделение CI-сборки и сетевого обновления OSM (30.12.2026)

В run `52683121557` шаги `npm install` и `npm run build` завершились успешно. Падение произошло только на внешней загрузке Overpass: `overpass-api.de` и `overpass.nchc.org.tw` вернули `fetch failed`, `overpass.kumi.systems` — `504 Gateway Timeout`. Это сетевой сбой внешних источников, а не ошибка сборки.

Workflow `.github/workflows/validate-city.yml` изменён: обычный push теперь проверяет локальную сборку, используя геометрию, уже сохранённую в репозитории. Свежая выгрузка OSM и загрузка артефакта запускаются только вручную через `workflow_dispatch` с флажком `refresh_osm=true`. Так временная недоступность Overpass не блокирует проверку игрового кода; при запросе свежей геометрии ошибка источника по-прежнему будет видна явно.

Предупреждение Vite о JS-бандле ~658 kB остаётся оптимизационным предупреждением, сборку не останавливает. Разделение кода можно выполнить отдельно, не смешивая его с географической работой.


## 15. Ориентация монументальной группы парка Рӯдаки (30.12.2026)

Группа памятника, арки и фонтана привязана к опубликованной координате 38.5763528, 68.7836056. Дворец Нации находится западнее парка; туристические описания указывают, что центральная аллея парка направлена к главному фасаду Дворца. Поэтому последовательность «фонтан → арка → памятник» ориентирована по оси запад–восток: локальный передний фонтан направлен к западу, в сторону Дворца. В `city.js` группе задан поворот `Math.PI / 2` вокруг Y. Это географически мотивированная ориентация композиции, но точное положение и направление каждого элемента всё ещё требуют визуальной проверки в сцене.

Полноценный периметр сада не выдумывался: сомнительный way `520892162` не используется как граница.


## 16. Разметка направлений и подвесные светофоры на магистральных перекрёстках (30.12.2026)

В `src/city.js` добавлены подвесные трёхсекционные светофоры на широких подходах к крупным перекрёсткам. Они используют ту же фазу сигнализации, что и наземные светофоры; логика приоритета автобусов остаётся общей. Отдельная регистрация подвесных головок в `signalJunctions` обеспечивает их синхронное обновление.

На широких подходах к узлам с несколькими направлениями нанесены стрелки движения: прямо, а на более широких проездах — также налево. Это только графическая разметка на существующем покрытии: ширина дорог, траектории автомобилей и игровое управление не менялись. Геометрия стрелок строится в мировых координатах по направлению каждого дорожного подхода.

Решение опирается на опубликованные примеры организации движения в Душанбе: подвесные сигналы над проезжей частью, выделенные полосы поворота и дополнительные стрелки светофоров описаны в материалах Asia-Plus/Минтранса; проект EcoMobility предусматривает разметку полос и управление движением на коридоре Исмоили Сомонӣ. Источники:
- https://asiaplus.news/en/2026/10/06/smart-traffic-lights-being-installed-in-dushanbe/
- https://www.adb.org/sites/default/files/project-documents/58427/58427-002-esamd-1179696-en.pdf

Проверка сборки для коммитов с подвесными светофорами завершилась успешно (`52684783635`, `52684794901`, `52684817012`). Разметка стрелок добавлена после этих проверок; её актуальная сборка должна быть подтверждена новым GitHub Actions run. Визуальный осмотр в браузере/на Android ещё не выполнен.\n## 17. Illuminated pedestrian-crossing projector supports\n\n- Added paired roadside cantilever projector units to mapped junction crossings on approaches at least 10 m wide.\n- The units are kept outside the carriageway and use instanced pole, bracket, housing and emissive lens meshes to limit draw calls on mobile.\n- The treatment follows the LED-projector concept described by NIAT Khovar on 3 October 2026; it is a visual approximation, not a claim that every mapped Dushanbe crossing has this equipment.\n- Existing zebra geometry, lane widths, traffic-signal phases and vehicle collision logic are unchanged.\n- Pending browser/Android visual inspection for placement, orientation and performance.\n
## 18. Bridge-edge vehicle parapets and reflective markers

- Added a continuous low concrete vehicle-containment parapet at the road/footway interface on generated river-crossing bridges, with a metal cap and traffic-facing reflective markers.
- Parapets sit outside each mapped road width; lane widths and bridge-deck carriageway dimensions are unchanged.
- The treatment is informed by the documented Ismoili Somoni Avenue bridge renovation, which included concrete side structures, metal railings and renewed pedestrian paths, and by Tajikistan road-safety guidance on bridge-edge protection.
- The model is a visual safety treatment, not a certified engineering design. Exact barrier transitions, structural ratings and site-specific standards remain outside the scope of this game asset.
- Pending browser/Android visual inspection for clear pedestrian width, vehicle clearance, orientation and performance.


## 19. Accessible boarding platforms at generated Somoni Avenue stops (30.12.2026)

- Added a shallow raised boarding platform beneath each generated shelter on the Ismoili Somoni corridor, with a tactile warning strip along the boarding edge and shallow access ramps at both ends.
- The platform and ramps are placed on the sidewalk side of the existing road edge. Existing carriageway width, bus-priority lane width, road geometry, vehicle routes and collision logic are unchanged.
- The treatment is aligned with the ADB Dushanbe Eco-Mobility ESMP, which identifies barrier-free bus stops, curb ramps and localized sidewalk/curb adjustments as accessibility measures, while keeping works within the existing right-of-way and avoiding road widening. Sources:
  - https://www.adb.org/sites/default/files/project-documents/58427/58427-002-esamd-1179696-en.pdf
  - https://www.adb.org/projects/58427-002/main
- These shelters remain generated visual placeholders along the mapped Somoni corridor; they are not a verified reconstruction of the 26 existing stop locations. Final placement, sidewalk clearance, ramp gradients and tactile layout require visual and site-specific review.
- Pending browser/Android visual inspection and mobile performance check.


## 20. Bus route identifiers and stop signage (30.12.2026)

- Replaced the placeholder stop display's invented live arrival countdown with a non-live timetable label and route numbers 8, 18 and 51.
- Added a physical green bus-stop pole sign carrying the same route identifiers.
- Updated the generated bus destination display to show route 51 and an east–west direction label. Route 51's published Dushanbe itinerary includes Ismoil Somoni Avenue and connects the city's eastern and western terminals.
- Route references: Ministry of Transport city-route directory and published route 51 itinerary:
  - https://www.mintrans.tj/index.php/surface-transport-city-routes-details/2
  - https://en.avesta.tj/2026/06/16/a-new-electric-bus-route-no-51-has-begun-operating-in-dushanbe/
- The route identifiers are illustrative corridor signage, not a claim that every generated shelter serves all three routes or that the game simulates a verified timetable. Generated stop positions remain visual placeholders, not surveyed coordinates of actual stops.
- Vehicle spawning, route geometry, traffic-signal priority, road width and collision logic are unchanged.
- Pending browser/Android visual inspection.

## 21. Bus 8 eastern terminal waiting forecourt
- Added a compact covered passenger waiting area beside the mapped endpoint of the Ismoili Somoni Avenue corridor.
- The Asian Development Bank's Dushanbe Eco-Mobility ESMP identifies the corridor's eastern endpoint as the Bus 8 terminal in Sino District; the terminal is represented as a visual landmark, not a surveyed depot footprint.
- Added a route-8 terminal sign, sheltered seating, passenger figures and a simple information display.
- The structure is placed outside the mapped 11 m road width; it does not add a vehicle turnaround, alter road geometry, change bus routes, or modify collision logic.
- The exact terminal building boundary and surveyed entrance position are not established by the schematic source. Placement and visual fit require in-game inspection.
- Source: ADB Dushanbe Eco-Mobility ESMP, corridor endpoints and schematic terminal layout (Figure 7–8, page 85).

## 22. Step-free access link at Bus 8 terminal
- Added a short paved pedestrian connection from the terminal waiting platform toward the existing sidewalk on the west side of Ismoili Somoni Avenue.
- Added a tactile guidance strip and low-level path lighting.
- The connection remains outside the mapped 11 m carriageway and does not introduce a new road crossing, widen the road, or change vehicle routing.
- This is a simplified game-world accessibility treatment; gradients, clear widths and tactile layout are not a certified construction design.
- Exact surveyed terminal entrance and sidewalk levels remain unverified; inspect alignment in the running game.

## 23. Geospatial QA: Bus 8 terminal placement is provisional (30.12.2026)

- A coordinate comparison found a material mismatch between the local game road data and the ADB corridor schematic. The ADB Figure 8 places the eastern Bus 8 terminal at approximately 68.7865°E, 38.5829°N (schematic, not to scale).
- Projecting that approximate point with the game's Dusti Square anchor places it around local scene coordinates (x ≈ 30 m, z ≈ 1,183 m). The current terminal model is at (-431.5 m, -818 m), beside the end of a local road segment labelled Ismoili Somoni Avenue.
- The nearest road point in the current `src/city-data.js` dataset is approximately 261 m from the ADB schematic point; therefore the current local road segment cannot be assumed to represent the real corridor endpoint.
- No terminal relocation was made: moving the model to the schematic point would leave it detached from the currently modelled road network. The terminal forecourt and step-free link remain visual placeholders, not geographically verified infrastructure.
- Updated the code comment to state this limitation explicitly. The mismatch must be resolved by checking the source OSM road geometry, coordinate projection and corridor alignment before extending the terminal or claiming accurate Bus 8 route geography.
- Reference: ADB Dushanbe Eco-Mobility ESMP, Figures 7–8 (page 85); Figure 8 is explicitly schematic and not to scale: https://www.adb.org/sites/default/files/project-documents/58427/58427-002-esamd-1179696-en.pdf
- No vehicle routes, road widths, collision geometry, terminal mesh placement, or gameplay behavior were changed.

## 24. Corridor-wide road-data coverage audit (30.12.2026)

- Added `scripts/audit-somoni-corridor.mjs` and `npm run audit:corridor` to compare the current local road network with the approximate west/east endpoint anchors in ADB ESMP Figure 8.
- The audit uses the game's Dusti Square projection anchor and reports the local road-data bounds, nearest road-segment distances to both corridor endpoints, and all road segments currently labelled Ismoili Somoni.
- ADB Figure 8 is explicitly schematic and not to scale. Its coordinates are QA anchors only; the script does not generate road geometry or move the terminal based on the schematic.
- This is a diagnostic guardrail, not a claim that the 7 km corridor is mapped. The current road dataset needs a verified OSM corridor extract before the bus-priority corridor and terminal can be accurately integrated.
- No game geometry, vehicle routing, road widths, collisions or terminal placement changed.

<!-- fetch-corridor -->


## 25. Получена геометрия коридора Сомони из OSM (30.12.2026)

GitHub Actions run #106 (commit `a8c5e2469366e6e552566a628f811fd6faf7ad44`) завершился успешно. Шаги `Fetch OSM Somoni corridor road geometry` и `Upload Somoni corridor road-data artifact` имеют conclusion `success`. Получен artifact `osm-somoni-corridor-road-data` (artifact ID `18215347144`, ZIP около 128 KiB; срок хранения до 13.01.2027).

Содержимое выгрузки:
- 1,866 OSM road ways в заданной области и около 300,936 м суммарной длины геометрии;
- фактические границы выгруженных геометрий: lat 38.5673852–38.6119001, lon 68.6861117–68.7971967 (way geometry может выходить за исходный bbox, если пересекает его);
- найдено 44 участка с именем `хиёбони Исмоили Сомонӣ` в классах trunk/primary/secondary; суммарно около 9,024 м, включая параллельные направления и соединения;
- геометрия основной улицы охватывает lon 68.7059179–68.7867008 и lat 38.5827710–38.5847967.

### Сверка с текущей сценовой проекцией

Для сравнения использована уже задокументированная проекция вокруг площади Дусти: географический якорь (38.57389, 68.78528) соответствует сценовой точке (-76.6, 179.9), +X на восток, +Z на север. При этой проекции основная OSM-геометрия Сомони занимает приблизительно:
- X: -6,984…+47 м;
- Z: +1,169…+1,394 м.

В текущем `src/city-data.js` присутствуют только 5 линий с именем `хиёбони Исмоили Сомонӣ`, все около X=-418 м и Z=-836…+59 м. Они не совпадают с полученной геометрией магистрали в общей проекции. Кроме того, текущая плоскость земли в `src/city.js` имеет ширину 2,400 м (X примерно ±1,200 м), поэтому западная часть коридора длиной около 7 км не поместится в существующую сцену без изменения её пространственного охвата.

### Решение

OSM-выгрузка подтверждена и сохранена как CI artifact, но пока не интегрируется в рендеринг и не подменяет `city-data.js`. Не переносить Bus 8 terminal, не сдвигать landmarks и не менять OX/масштаб сцены по одному только bounding box. Следующий этап — спроектировать единый городской viewport/локальную проекцию для протяжённого коридора, проверить привязку площади Дусти, реки, мостов и терминала на общей карте, затем импортировать только нужные дорожные классы с контролем топологии и мобильной производительности.

Источник геометрии: OpenStreetMap contributors, ODbL 1.0; исходный JSON был сформирован Overpass API на 30.12.2026 05:54:23 UTC. Выгрузка является дорожным QA-слоем, а не готовым игровым дорожным графом.


### Сохранение проверенного слоя

Выбранные 44 именованных участка магистрали сохранены в `src/roads/osm-somoni-avenue.json` (WGS84 lat/lon, OSM way IDs, highway class, oneway, lanes, длина и геометрия). Коммит данных: `6d8098e8fc58d309f1d0e1ee1abad25b502ae5fd`. Файл предназначен для дальнейшей геопространственной проверки и пока не импортируется в игровой рендер.
