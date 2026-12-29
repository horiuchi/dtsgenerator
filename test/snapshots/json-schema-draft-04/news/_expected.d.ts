declare namespace Schema {
    /**
     * News
     * News data API
     */
    export interface News {
        /**
         * unique id of news article
         * example:
         * 1
         */
        id?: News.Definitions.Id;
        /**
         * article's title
         * example:
         * Activities in Full Swing at U.S.
         */
        title: News.Definitions.Title;
        /**
         * article's date
         * example:
         * June 09, 2014
         */
        time: News.Definitions.Time;
        /**
         * article's detail text ( is linefeed character.)
         * example:
         *  line1.
         * line2.
         */
        detail: News.Definitions.Detail;
        /**
         * article's image url
         * example:
         * http://image.example.com/images/logo_bug_2013_thumb_20140604144404730.jpg
         */
        imageUrl?: News.Definitions.ImageUrl /* uri */;
        /**
         * article's page url for hs
         * example:
         * http://www.example.com/static/news/201406140001.html
         */
        detailUrl?: News.Definitions.DetailUrl /* uri */;
        createdAt?: /* when news was created */ News.Definitions.CreatedAt;
        updatedAt?: /* when news was updated */ News.Definitions.UpdatedAt;
    }
    namespace News {
        namespace Definitions {
            /**
             * when news was created
             */
            export type CreatedAt = /**
             * example:
             * 2012-01-01T12:00:00Z
             */
            Date /* date-time */;
            /**
             * example:
             * 2012-01-01T12:00:00Z
             */
            export type Date = string; // date-time
            /**
             * article's detail text ( is linefeed character.)
             * example:
             *  line1.
             * line2.
             */
            export type Detail = string;
            /**
             * article's page url for hs
             * example:
             * http://www.example.com/static/news/201406140001.html
             */
            export type DetailUrl = string | null; // uri
            /**
             * unique id of news article
             * example:
             * 1
             */
            export type Id = number;
            /**
             * article's image url
             * example:
             * http://image.example.com/images/logo_bug_2013_thumb_20140604144404730.jpg
             */
            export type ImageUrl = string | null; // uri
            /**
             * article's date
             * example:
             * June 09, 2014
             */
            export type Time = string;
            /**
             * article's title
             * example:
             * Activities in Full Swing at U.S.
             */
            export type Title = string;
            /**
             * when news was updated
             */
            export type UpdatedAt = /**
             * example:
             * 2012-01-01T12:00:00Z
             */
            Date /* date-time */;
        }
    }
}
