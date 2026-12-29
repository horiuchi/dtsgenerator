declare namespace Components {
    namespace Schemas {
        export interface Resource {
            /**
             * Resource ID
             * example:
             * 21c6492a-77ab-4ae0-a709-d6bc54ce2693
             */
            resourceId: ResourceId /* uuid */;
        }
        /**
         * Resource ID
         * example:
         * 21c6492a-77ab-4ae0-a709-d6bc54ce2693
         */
        export type ResourceId = string; // uuid
    }
}
