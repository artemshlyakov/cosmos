-- Приводим госномера к единому виду: заглавные, без пробелов, латинские двойники кириллических букв заменяются кириллицей
UPDATE orders SET plate = replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(
  upper(replace(replace(plate, ' ', ''), '-', '')),
  'A','А'),'B','В'),'E','Е'),'K','К'),'M','М'),'H','Н'),'O','О'),'P','Р'),'C','С'),'T','Т'),'Y','У'),'X','Х');
