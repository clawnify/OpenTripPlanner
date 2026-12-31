-- Fictional trip plan for an isolated demo. Place names and addresses are invented; coordinates sit around the
-- app's default map centre. The photos are the app's own samples. Settings are written by the app itself on first request.
INSERT INTO categories (id,name,color,icon,created_at) VALUES
(1,'Food','#EA580C','utensils',datetime('now','-30 days')),
(2,'Activities','#FFFFFF','camera',datetime('now','-30 days')),
(3,'Hotel','#7C3AED','bed-double',datetime('now','-30 days')),
(4,'Shopping','#CD34B0','shopping-bag',datetime('now','-30 days'));

INSERT INTO pois (id,name,category_id,lat,lng,address,price,currency,visited,favorite,rating,notes,created_at,image_url,image_credit,image_source) VALUES
(1,'Riverside Tower Walk',2,38.6916,-9.2160,'Riverside promenade (sample)',8,'EUR',0,1,5,'Go early, before the tour buses.',datetime('now','-20 days'),'/samples/belem-tower.svg','Szilas, CC0','https://commons.wikimedia.org/wiki/File:Torre_de_Bel%C3%A9m_2006-01-03_Lisbon_01.jpg'),
(2,'Harbour Food Hall',1,38.7077,-9.1459,'Waterfront (sample)',NULL,'EUR',0,1,5,'Shared tables, many small stalls.',datetime('now','-20 days'),'/samples/time-out-market.svg','Ji Soo Song, CC BY 2.0','https://commons.wikimedia.org/wiki/File:Lisbon_Time_Out_Market_(48679798813).jpg'),
(3,'Old Town Viewpoint',2,38.7128,-9.1287,'Old town hill (sample)',NULL,'EUR',1,1,4,'Best at sunset.',datetime('now','-19 days'),'/samples/alfama.svg','Jakub Hałun, CC BY 4.0','https://commons.wikimedia.org/wiki/File:View_from_Miradouro_de_Santa_Luzia,_Lisbon,_20250606_1956_0415.jpg'),
(4,'Hilltop Guesthouse',3,38.7139,-9.1394,'City centre (sample)',140,'EUR',0,0,4,'Check-in from 15:00.',datetime('now','-18 days'),NULL,NULL,NULL),
(5,'Makers'' Market',4,38.7016,-9.1786,'West riverside (sample)',NULL,'EUR',0,0,4,'Open weekends only.',datetime('now','-15 days'),'/samples/lx-factory.svg','Bex Walton, CC BY 2.0','https://commons.wikimedia.org/wiki/File:LX_Factory_(22342591986).jpg'),
(6,'Tiled Corner Café',1,38.7110,-9.1360,'Lower town (sample)',12,'EUR',0,0,4,NULL,datetime('now','-12 days'),NULL,NULL,NULL),
(7,'Botanical Garden Loop',2,38.7180,-9.1500,'Garden district (sample)',5,'EUR',0,0,3,'About an hour on foot.',datetime('now','-10 days'),NULL,NULL,NULL),
(8,'Cloister by the River',2,38.6979,-9.2065,'Riverside promenade (sample)',10,'EUR',0,0,5,'Closed on Mondays.',datetime('now','-9 days'),'/samples/jeronimos-monastery.svg','Jakub Hałun, CC BY 4.0','https://commons.wikimedia.org/wiki/File:Jer%C3%B3nimos_Monastery_in_Bel%C3%A9m,_Lisbon,_20250604_1343_9263.jpg');

INSERT INTO trips (id,title,destination,start_date,end_date,notes,color,created_at) VALUES
(1,'Long weekend in Lisbon','Lisbon, Portugal',date('now','+14 days'),date('now','+16 days'),'Slow mornings, one big sight a day, dinner by the water.','amber',datetime('now','-9 days')),
(2,'Coast road trip','Cascais, Portugal',NULL,NULL,'Collect places first, pick dates later.','sky',datetime('now','-3 days')),
(3,'Porto with the team','Porto, Portugal',date('now','-40 days'),date('now','-39 days'),NULL,'teal',datetime('now','-60 days'));

INSERT INTO trip_days (id,trip_id,day_index,date,title) VALUES
(1,1,1,date('now','+14 days'),'River and the west'),
(2,1,2,date('now','+15 days'),'Old town'),
(3,1,3,date('now','+16 days'),'Markets and departure'),
(4,2,1,NULL,'Lighthouses'),
(5,3,1,date('now','-40 days'),NULL),
(6,3,2,date('now','-39 days'),NULL);

INSERT INTO day_stops (id,day_id,poi_id,sort_order,arrive_time,duration_min,note) VALUES
(1,1,8,0,'14:00',75,NULL),
(2,1,1,1,'16:00',90,'Walk along the water between the two.'),
(3,1,2,2,'19:30',90,'Dinner'),
(4,2,6,0,'09:00',45,'Breakfast'),
(5,2,3,1,'10:30',60,NULL),
(6,2,7,2,'14:00',60,NULL),
(7,3,5,0,'10:00',90,NULL),
(8,3,2,1,'12:30',60,'Lunch before the airport');

INSERT INTO day_stops (id,day_id,title,sort_order,arrive_time,duration_min) VALUES
(9,2,'Free evening',3,'18:00',NULL),
(10,4,'Pick three lighthouses',0,NULL,NULL);

INSERT INTO bookings (id,trip_id,type,title,start_date,start_time,end_date,end_time,location,end_location,confirmation,price,currency,note) VALUES
(1,1,'flight','XX 1351 to Lisbon',date('now','+14 days'),'08:40',date('now','+14 days'),'10:35','Amsterdam','Lisbon','SAMPLE1',118,'EUR',NULL),
(2,1,'stay','Hilltop Guesthouse',date('now','+14 days'),'12:30',date('now','+16 days'),'11:00','City centre (sample)',NULL,'SAMPLE2',280,'EUR','Breakfast from 07:30.'),
(3,1,'flight','XX 1358 to Amsterdam',date('now','+16 days'),'17:20',date('now','+16 days'),'21:15','Lisbon','Amsterdam','SAMPLE3',96,'EUR',NULL);
