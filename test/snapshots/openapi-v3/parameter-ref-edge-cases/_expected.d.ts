declare namespace Components {
    export interface HeaderParameters {
        ApiKey?: Parameters.ApiKey;
        TraceHeader?: Parameters.TraceHeader;
    }
    namespace Parameters {
        export type Alias = Offset;
        export type ApiKey = string;
        export type Limit = number;
        export type NotAParameter = number;
        export type Offset = number;
        export type PathId = string;
        export type TraceHeader = string;
    }
    export interface PathParameters {
        PathId?: Parameters.PathId;
    }
    export interface QueryParameters {
        Alias?: Parameters.Alias;
        Offset?: Parameters.Offset;
        Limit?: Parameters.Limit;
        NotAParameter?: Parameters.NotAParameter;
    }
}
declare namespace Paths {
    namespace GetItem {
        export interface HeaderParameters {
            "X-Api-Key": Parameters.XApiKey;
        }
        namespace Parameters {
            export type $5 = Components.Parameters.NotAParameter;
            export type IdPath = Components.Parameters.PathId;
            export type IdQuery = number;
            export type Limit = Components.Parameters.Limit;
            export type Offset = Components.Parameters.Alias;
            export type XApiKey = Components.Parameters.ApiKey;
        }
        export interface PathParameters {
            id: Parameters.IdPath;
        }
        export interface QueryParameters {
            id: Parameters.IdQuery;
            offset?: Parameters.Offset;
            limit?: Parameters.Limit;
        }
        namespace Responses {
            export interface $200 {
            }
        }
    }
    namespace Items$Id {
        export interface HeaderParameters {
            "X-Trace-Id"?: Parameters.XTraceId;
        }
        namespace Parameters {
            export type XTraceId = Components.Parameters.TraceHeader;
        }
    }
}
