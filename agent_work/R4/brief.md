# R4 · Docker persistence

Sol builds. Astra reviews. The controlling agent commits.

Wire local PostgreSQL and SeaweedFS behind the existing repository and blob boundaries. Use explicit SQL, preserve operation ordering and atomic compare-and-set updates, and keep the default SQLite/filesystem test mode. The Docker path should use the same ownership boundary and the configured database for authentication. Select adapters explicitly through scoped config.

Disposable Docker probe already established authenticated SQL and byte-identical S3 put/get with `postgres:18.7-alpine` and `chrislusf/seaweedfs:4.54` over loopback. Run contract checks through the app adapters as well, including exact replay/conflict for uploaded content and durable work after restart. Use the canned model for verification, as with the SQLite suite.
