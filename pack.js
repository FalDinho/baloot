/* القطع الموجودة داخل مجلد cards، واللعبة تركب منها كل الورق. القطعة الناقصة يبقى مكانها الرسم القديم.
   الأسماء: frame الإطار، S D H C العلامات، K Q J الأيقونات، back ظهر الورقة، rug السجادة، bg الخلفية، avatar صورة اللاعب
   إذا اكتملت: images: ['frame', 'S', 'D', 'H', 'C', 'K', 'Q', 'J', 'back'] */
self.BALOOT_PACK = { dir: 'cards/', ext: 'webp', images: ['frame', 'S', 'D', 'H', 'C', 'K', 'Q', 'J', 'back', 'rug', 'bg', 'avatar', 'win', 'lose', 'made', 'down', 'kaboot', 'qaid', 'seat', 'bot', 'home', 'home-m',
    'p1', 'p2', 'p3', 'p4', 'p5', 'p6', 'p7', 'p9', 'p10', 'p11', 'p12'],
  // أصوات الورق من Kenney.nl، رخصة CC0
  sounds: { play: 'sounds/play.mp3', play2: 'sounds/play2.mp3', play3: 'sounds/play3.mp3', deal: 'sounds/deal.mp3', take: 'sounds/take.mp3', sawa: 'sounds/sawa.mp3', win: 'sounds/win.mp3', click: 'sounds/click.mp3' } };
