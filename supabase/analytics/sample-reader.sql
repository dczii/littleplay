\getenv reader_password READER_PASSWORD
create role littleplay_metabase login password :'reader_password' in role littleplay_reporting;
alter role littleplay_metabase set default_transaction_read_only = on;
alter role littleplay_metabase set statement_timeout = '15s';
